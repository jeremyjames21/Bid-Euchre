import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, RoomView, ServerMessage } from "@workspace/game";

const TOKEN_KEY = "horses-player-token";

function playerToken(): string {
  let token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

export type GameAction = Exclude<ClientMessage, { type: "join" }>;

export interface GameRoom {
  /** null until the first state arrives */
  view: RoomView | null;
  status: "connecting" | "connected" | "reconnecting" | "notFound";
  /** Last rejected action, cleared automatically after a few seconds */
  error: string | null;
  send: (action: GameAction) => void;
}

/** Live connection to a room. Reconnects automatically and keeps your seat. */
export function useGameRoom(code: string): GameRoom {
  const [view, setView] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<GameRoom["status"]>("connecting");
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    setView(null);
    setStatus("connecting");

    const connect = () => {
      const protocol = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${location.host}/api/ws`);
      socket.current = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: "join", code: code.toUpperCase(), token: playerToken() } satisfies ClientMessage));
        ping = setInterval(() => ws.send('{"type":"ping"}'), 25000);
      };
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data as string) as ServerMessage;
        if (message.type === "state") {
          setView(message.view);
          setStatus("connected");
        } else if (message.type === "error") {
          setError(message.message);
        } else if (message.type === "notFound") {
          stopped = true;
          setStatus("notFound");
          ws.close();
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (stopped) return;
        setStatus("reconnecting");
        retry = setTimeout(connect, 1500);
      };
    };
    connect();

    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket.current?.close();
    };
  }, [code]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);

  const send = useCallback((action: GameAction) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(action));
    else setError("Not connected yet. Try again in a moment.");
  }, []);

  return { view, status, error, send };
}
