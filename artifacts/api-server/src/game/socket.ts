import type { Server } from "node:http";
import { pool } from "@workspace/db";
import type { ServerMessage } from "@workspace/game";
import { WebSocket, WebSocketServer } from "ws";
import { logger } from "../lib/logger";
import { applyAction } from "./actions";
import { botAct } from "./bot";
import { collectTrick, finishKittyReveal, finishLaydown, GameError, viewFor, type GameState } from "./engine";
import { clientMessage } from "./messages";
import { loadRoom, ROOM_CHANNEL, updateRoom } from "./store";

interface Session {
  code: string;
  token: string;
}

const BOT_DELAY_MS = 900;
const TRICK_DELAY_MS = 2500;

const rooms = new Map<string, Map<WebSocket, Session>>();
const queues = new Map<string, Promise<void>>();
const timers = new Map<string, { version: number; timeout: NodeJS.Timeout }>();

function send(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

/** Runs tasks for one room in order, so clients never receive an older state after a newer one. */
function broadcast(code: string): Promise<void> {
  const next = (queues.get(code) ?? Promise.resolve())
    .then(async () => {
      const clients = rooms.get(code);
      if (!clients) return;
      const state = await loadRoom(code);
      if (!state) return;
      for (const [ws, session] of clients) send(ws, { type: "state", view: viewFor(code, state, session.token) });
      scheduleAutomaticStep(code, state);
    })
    .catch((err) => logger.error({ err, code }, "Broadcast failed"));
  queues.set(code, next);
  return next;
}

/**
 * Bot turns and trick collection. The pending step is derived from stored state and
 * guarded by its version, so it resumes after a restart and never runs twice.
 */
function scheduleAutomaticStep(code: string, state: GameState): void {
  const collecting = state.trickWinner !== null;
  const revealingKitty = state.phase === "kittyReveal";
  const revealingLaydown = state.phase === "laydown";
  const botTurn = state.turn !== null && state.seats[state.turn]?.isBot === true;
  const existing = timers.get(code);
  if (existing?.version === state.version) return;
  if (existing) clearTimeout(existing.timeout);
  timers.delete(code);
  if (!collecting && !revealingKitty && !revealingLaydown && !botTurn) return;

  const timeout = setTimeout(
    () => {
      updateRoom(code, (current) => {
        if (current.version !== state.version) return false;
        if (current.trickWinner !== null) collectTrick(current);
        else if (current.phase === "kittyReveal") finishKittyReveal(current);
        else if (current.phase === "laydown") finishLaydown(current);
        else botAct(current, current.turn!);
        current.version += 1;
        return true;
      }).catch((err) => {
        timers.delete(code);
        logger.error({ err, code }, "Automatic step failed");
      });
    },
    collecting ? TRICK_DELAY_MS : revealingKitty ? 3000 : revealingLaydown ? 5000 : BOT_DELAY_MS,
  );
  timers.set(code, { version: state.version, timeout });
}

/** Relays database notifications so every server instance updates its own clients. */
async function listenForChanges(): Promise<void> {
  try {
    const client = await pool.connect();
    client.on("notification", (n) => {
      if (n.payload) void broadcast(n.payload);
    });
    client.once("error", (err) => {
      logger.error({ err }, "Room listener lost");
      client.release(true);
      setTimeout(() => void listenForChanges(), 1000);
    });
    await client.query(`LISTEN ${ROOM_CHANNEL}`);
    for (const code of rooms.keys()) void broadcast(code);
  } catch (err) {
    logger.error({ err }, "Could not start room listener");
    setTimeout(() => void listenForChanges(), 2000);
  }
}

async function setPresence({ code, token }: Session, online: boolean, notify: boolean): Promise<void> {
  await updateRoom(
    code,
    (state) => {
      const player = state.seats.find((p) => p?.token === token);
      if (!player) return false;
      player.lastSeen = online ? Date.now() : 0;
      return true;
    },
    { notify },
  );
}

export function attachGameSocket(server: Server): void {
  pool.on("error", (err) => logger.error({ err }, "Database pool error"));
  void listenForChanges();

  const wss = new WebSocketServer({ server, path: "/api/ws", maxPayload: 4096 });
  wss.on("connection", (ws) => {
    let session: Session | null = null;
    // Messages from one socket are handled strictly in order.
    let chain = Promise.resolve();

    const handle = async (raw: string) => {
      const parsed = clientMessage.safeParse(JSON.parse(raw));
      if (!parsed.success) throw new GameError("That request was not understood. Names can be up to 20 characters.");
      const message = parsed.data;

      if (message.type === "join") {
        if (session) return;
        const code = message.code.toUpperCase();
        if (!(await loadRoom(code))) return send(ws, { type: "notFound" });
        if (ws.readyState !== WebSocket.OPEN) return;
        session = { code, token: message.token };
        const clients = rooms.get(code) ?? new Map<WebSocket, Session>();
        clients.set(ws, session);
        rooms.set(code, clients);
        await setPresence(session, true, true);
        await broadcast(code);
        return;
      }
      if (!session) throw new GameError("Join a room first.");
      if (message.type === "ping") {
        await setPresence(session, true, false);
        return;
      }
      const { code, token } = session;
      await updateRoom(code, (state) => {
        applyAction(state, token, message);
        state.version += 1;
      });
    };

    ws.on("message", (data) => {
      chain = chain
        .then(() => handle(data.toString()))
        .catch((err) => {
          if (err instanceof GameError) return send(ws, { type: "error", message: err.message });
          logger.error({ err }, "Game message failed");
          send(ws, { type: "error", message: "Something went wrong. Please try again." });
        });
    });
    ws.on("error", (err) => logger.warn({ err }, "Socket error"));
    ws.on("close", () => {
      chain = chain
        .then(async () => {
          if (!session) return;
          const { code, token } = session;
          const clients = rooms.get(code);
          clients?.delete(ws);
          const stillHere = [...(clients?.values() ?? [])].some((s) => s.token === token);
          if (clients?.size === 0) {
            rooms.delete(code);
            queues.delete(code);
            clearTimeout(timers.get(code)?.timeout);
            timers.delete(code);
          }
          if (!stillHere) await setPresence(session, false, true);
        })
        .catch((err) => logger.error({ err }, "Disconnect handling failed"));
    });
  });
}
