import type { Seat } from "@workspace/game";
import * as engine from "./engine";
import { GameError, type GameState } from "./engine";
import type { Action } from "./messages";

const BOT_NAMES = ["Dusty", "Maple", "Clover", "Juniper"];

export function applyAction(state: GameState, token: string, action: Action): void {
  const index = state.seats.findIndex((p) => p?.token === token);
  const seat = index === -1 ? null : (index as Seat);
  const inLobby = () => {
    if (state.phase !== "lobby") throw new GameError("The game has already started.");
  };

  if (action.type === "sit") {
    inLobby();
    if (state.seats[action.seat] && action.seat !== seat) throw new GameError("That seat is taken.");
    if (seat !== null) state.seats[seat] = null;
    state.seats[action.seat] = { name: action.name, isBot: false, ready: false, token, lastSeen: Date.now() };
    return;
  }

  if (seat === null) throw new GameError("Take a seat first.");

  switch (action.type) {
    case "leaveSeat":
      inLobby();
      state.seats[seat] = null;
      break;
    case "ready":
      inLobby();
      state.seats[seat]!.ready = action.ready;
      break;
    case "addBot":
      inLobby();
      if (state.seats[action.seat]) throw new GameError("That seat is taken.");
      state.seats[action.seat] = {
        name: `${BOT_NAMES[action.seat]} (bot)`,
        isBot: true,
        ready: true,
        token: null,
        lastSeen: 0,
      };
      break;
    case "removeBot":
      inLobby();
      if (!state.seats[action.seat]?.isBot) throw new GameError("There is no bot in that seat.");
      state.seats[action.seat] = null;
      break;
    case "bid":
      engine.bid(state, seat, { tricks: action.tricks, trump: action.trump });
      break;
    case "pass":
      engine.bid(state, seat, null);
      break;
    case "discard":
      engine.discard(state, seat, action.cardIds);
      break;
    case "play":
      engine.play(state, seat, action.cardId);
      break;
    case "nextHand":
      engine.nextHand(state);
      break;
    case "rematch":
      engine.rematch(state);
      break;
  }
  engine.startIfReady(state);
}
