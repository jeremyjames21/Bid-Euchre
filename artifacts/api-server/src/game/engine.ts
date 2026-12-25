import { randomInt } from "node:crypto";
import {
  ALL_TRICKS_SCORE,
  HAND_SIZE,
  KITTY_SIZE,
  MAX_BID,
  MIN_BID,
  WINNING_SCORE,
  buildDeck,
  cardStrength,
  effectiveSuit,
  legalCards,
  nextSeat,
  teamOf,
  winningPlay,
  type Bid,
  type BidAction,
  type Card,
  type HandResult,
  type Phase,
  type Play,
  type RoomView,
  type Seat,
  type TeamId,
  type Trump,
} from "@workspace/game";

export interface Player {
  name: string;
  isBot: boolean;
  ready: boolean;
  /** Secret identifying the human in this seat; null for bots */
  token: string | null;
  /** Epoch ms of the last heartbeat; 0 once disconnected */
  lastSeen: number;
}

export interface GameState {
  /** Increases with every game change (not heartbeats) */
  version: number;
  phase: Phase;
  seats: (Player | null)[];
  dealer: Seat;
  handNumber: number;
  turn: Seat | null;
  hands: Card[][];
  kitty: Card[];
  discards: Card[];
  biddingHistory: BidAction[];
  highBid: Bid | null;
  trick: Play[];
  trickWinner: Seat | null;
  lastTrick: { plays: Play[]; winner: Seat } | null;
  tricksWon: [number, number];
  scores: [number, number];
  history: HandResult[];
  winner: TeamId | null;
  /** Remaining cards revealed when a team can force every remaining trick. */
  laydown: { seat: Seat; hands: Card[][] } | null;
}

/** A rule violation whose message is safe to show to the player. */
export class GameError extends Error {}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new GameError(message);
}

export function newGame(): GameState {
  return {
    version: 0,
    phase: "lobby",
    seats: [null, null, null, null],
    dealer: randomInt(4) as Seat,
    handNumber: 0,
    turn: null,
    hands: [[], [], [], []],
    kitty: [],
    discards: [],
    biddingHistory: [],
    highBid: null,
    trick: [],
    trickWinner: null,
    lastTrick: null,
    tricksWon: [0, 0],
    scores: [0, 0],
    history: [],
    winner: null,
    laydown: null,
  };
}

function deal(state: GameState): void {
  const deck = buildDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  state.hands = [0, 1, 2, 3].map((s) => deck.slice(s * HAND_SIZE, (s + 1) * HAND_SIZE));
  state.kitty = deck.slice(4 * HAND_SIZE, 4 * HAND_SIZE + KITTY_SIZE);
  state.discards = [];
  state.biddingHistory = [];
  state.highBid = null;
  state.trick = [];
  state.trickWinner = null;
  state.lastTrick = null;
  state.laydown = null;
  state.tricksWon = [0, 0];
  state.handNumber += 1;
  state.phase = "bidding";
  state.turn = nextSeat(state.dealer);
}

export function startIfReady(state: GameState): void {
  if (state.phase === "lobby" && state.seats.every((p) => p?.ready)) deal(state);
}

export function bid(state: GameState, seat: Seat, choice: { tricks: number; trump: Trump } | null): void {
  assert(state.phase === "bidding" && state.turn === seat, "It is not your turn to bid.");
  if (choice) {
    assert(choice.tricks >= MIN_BID && choice.tricks <= MAX_BID, `Bids run from ${MIN_BID} to ${MAX_BID}.`);
    assert(!state.highBid || choice.tricks > state.highBid.tricks, "Your bid must be higher than the current bid.");
    state.highBid = { seat, ...choice };
  } else {
    assert(state.highBid || seat !== state.dealer, "Everyone passed, so the dealer must bid.");
  }
  state.biddingHistory.push({ seat, bid: choice });

  if (state.biddingHistory.length < 4) {
    state.turn = nextSeat(seat);
    return;
  }
  const winner = state.highBid!.seat;
  state.phase = "kittyReveal";
  state.turn = winner;
}

/** After all players have seen the kitty, transfer it to the bidder's hand. */
export function finishKittyReveal(state: GameState): void {
  assert(state.phase === "kittyReveal" && state.highBid, "There is no kitty to reveal.");
  const winner = state.highBid.seat;
  state.hands[winner]!.push(...state.kitty);
  state.phase = "exchange";
  state.turn = winner;
}

export function discard(state: GameState, seat: Seat, cardIds: string[]): void {
  assert(state.phase === "exchange" && state.turn === seat, "You cannot discard right now.");
  const ids = new Set(cardIds);
  const hand = state.hands[seat]!;
  const thrown = hand.filter((c) => ids.has(c.id));
  assert(cardIds.length === KITTY_SIZE && thrown.length === KITTY_SIZE, `Choose exactly ${KITTY_SIZE} cards to discard.`);
  state.discards = thrown;
  state.hands[seat] = hand.filter((c) => !ids.has(c.id));
  state.kitty = [];
  state.phase = "playing";
}

export function play(state: GameState, seat: Seat, cardId: string): void {
  assert(state.phase === "playing" && state.turn === seat, "It is not your turn to play.");
  const hand = state.hands[seat]!;
  const trump = state.highBid!.trump;
  const card = hand.find((c) => c.id === cardId);
  assert(card, "That card is not in your hand.");
  assert(legalCards(hand, state.trick, trump).includes(card), "You must follow suit.");
  state.hands[seat] = hand.filter((c) => c.id !== cardId);
  state.trick.push({ seat, card });
  if (state.trick.length < 4) {
    state.turn = nextSeat(seat);
  } else {
    state.trickWinner = winningPlay(state.trick, trump).seat;
    state.turn = null;
  }
}

/** Clears a finished trick and, after the last one, scores the hand. */
export function collectTrick(state: GameState): void {
  const winner = state.trickWinner;
  if (winner === null) return;
  state.tricksWon[teamOf(winner)] += 1;
  state.lastTrick = { plays: state.trick, winner };
  state.trick = [];
  state.trickWinner = null;
  if (state.hands.some((h) => h.length > 0)) {
    state.turn = winner;
    const laydownSeat = guaranteedSweepLead(state, winner);
    if (laydownSeat !== null) {
      state.laydown = { seat: laydownSeat, hands: state.hands.map((hand) => [...hand]) };
      state.phase = "laydown";
      state.turn = null;
    }
    return;
  }
  scoreHand(state);
}

/**
 * The current leader can win every remaining trick using only their own hand.
 * Partner cards are not included in the run; only opponents' overcards are checked.
 */
function guaranteedSweepLead(state: GameState, leader: Seat): Seat | null {
  const trump = state.highBid!.trump;
  const leaderHand = state.hands[leader]!;
  const tricksLeft = leaderHand.length;
  if (tricksLeft === 0) return null;

  for (const suit of ["S", "H", "C", "D"] as const) {
    // A void player could trump a non-trump lead, so only trump leads are safe.
    if (trump !== "NTH" && trump !== "NTL" && suit !== trump) continue;
    const leaderRun = leaderHand
      .filter((card) => effectiveSuit(card, trump) === suit);
    if (leaderRun.length !== tricksLeft) continue;

    const opposingStrengths = state.hands
      .filter((_, seat) => teamOf(seat as Seat) !== teamOf(leader))
      .flat()
      .filter((card) => effectiveSuit(card, trump) === suit)
      .map((card) => cardStrength(card, trump));
    const strongestOpponent = Math.max(-1, ...opposingStrengths);
    if (leaderRun.every((card) => cardStrength(card, trump) >= strongestOpponent)) return leader;
  }
  return null;
}

/** Finish the visible laydown and score its forced remaining tricks. */
export function finishLaydown(state: GameState): void {
  assert(state.phase === "laydown" && state.laydown, "There is no laydown to finish.");
  const tricksLeft = state.hands[0]!.length;
  state.tricksWon[teamOf(state.laydown.seat)] += tricksLeft;
  state.hands = [[], [], [], []];
  scoreHand(state);
}

export function scoreHand(state: GameState): void {
  const contract = state.highBid!;
  const bidders = teamOf(contract.seat);
  const defenders = (1 - bidders) as TeamId;
  const made = state.tricksWon[bidders] >= contract.tricks;
  const delta: [number, number] = [0, 0];
  if (made) delta[bidders] = state.tricksWon[bidders] === HAND_SIZE ? ALL_TRICKS_SCORE : contract.tricks;
  else delta[bidders] = -contract.tricks;
  delta[defenders] = state.tricksWon[defenders] === HAND_SIZE ? ALL_TRICKS_SCORE : state.tricksWon[defenders];

  state.scores = [state.scores[0] + delta[0], state.scores[1] + delta[1]];
  state.history.push({
    handNumber: state.handNumber,
    bid: contract,
    tricksWon: [...state.tricksWon],
    made,
    delta,
    scores: [...state.scores],
  });
  state.turn = null;

  // If both teams get there on the same hand, the bidding team wins.
  if (state.scores[bidders] >= WINNING_SCORE) state.winner = bidders;
  else if (state.scores[defenders] >= WINNING_SCORE) state.winner = defenders;
  state.phase = state.winner === null ? "handOver" : "gameOver";
}

export function nextHand(state: GameState): void {
  assert(state.phase === "handOver", "The next hand cannot be dealt yet.");
  state.dealer = nextSeat(state.dealer);
  deal(state);
}

export function rematch(state: GameState): void {
  assert(state.phase === "gameOver", "The game is not over yet.");
  const seats = state.seats.map((p) => p && { ...p, ready: p.isBot });
  Object.assign(state, newGame(), { version: state.version, seats });
}

/** Heartbeats arrive every 25s; allow one to be missed. */
const ONLINE_WINDOW_MS = 60_000;

export function viewFor(code: string, state: GameState, token: string): RoomView {
  const index = state.seats.findIndex((p) => p?.token === token);
  const you = index === -1 ? null : (index as Seat);
  const hand = you === null ? [] : state.hands[you]!;
  const myTurn = you !== null && state.turn === you;
  return {
    code,
    phase: state.phase,
    you,
    seats: state.seats.map(
      (p, seat) =>
        p && {
          seat: seat as Seat,
          name: p.name,
          isBot: p.isBot,
          ready: p.ready,
          connected: p.isBot || Date.now() - p.lastSeen < ONLINE_WINDOW_MS,
          cardCount: state.hands[seat]!.length,
        },
    ),
    dealer: state.dealer,
    handNumber: state.handNumber,
    turn: state.turn,
    hand,
    legalCardIds:
      myTurn && state.phase === "playing"
        ? legalCards(hand, state.trick, state.highBid!.trump).map((c) => c.id)
        : [],
    kittyCardIds: myTurn && state.phase === "exchange" ? state.kitty.map((c) => c.id) : [],
    kittyRevealCards: state.phase === "kittyReveal" ? [...state.kitty] : [],
    laydown: state.phase === "laydown" ? state.laydown : null,
    biddingHistory: state.biddingHistory,
    highBid: state.highBid,
    trick: state.trick,
    trickWinner: state.trickWinner,
    lastTrick: state.lastTrick,
    tricksWon: state.tricksWon,
    scores: state.scores,
    history: state.history,
    winner: state.winner,
  };
}
