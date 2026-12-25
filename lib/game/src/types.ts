export type Suit = "S" | "H" | "C" | "D";
/** NTH = No Trump High (A is high), NTL = No Trump Low (9 is high). */
export type Trump = Suit | "NTH" | "NTL";
export type Rank = "9" | "10" | "J" | "Q" | "K" | "A";

export interface Card {
  /** Unique across the 48-card deck, e.g. "S-J-1". */
  id: string;
  suit: Suit;
  rank: Rank;
}

/** Seats run clockwise 0..3. Team 0 is seats 0 and 2, team 1 is seats 1 and 3. */
export type Seat = 0 | 1 | 2 | 3;
export type TeamId = 0 | 1;

export type Phase = "lobby" | "bidding" | "kittyReveal" | "exchange" | "playing" | "laydown" | "handOver" | "gameOver";

export interface Bid {
  seat: Seat;
  tricks: number;
  trump: Trump;
}

export interface BidAction {
  seat: Seat;
  /** null means pass */
  bid: { tricks: number; trump: Trump } | null;
}

export interface Play {
  seat: Seat;
  card: Card;
}

export interface HandResult {
  handNumber: number;
  bid: Bid;
  tricksWon: [number, number];
  made: boolean;
  /** Score change per team for this hand */
  delta: [number, number];
  /** Totals after this hand */
  scores: [number, number];
}

export interface SeatView {
  seat: Seat;
  name: string;
  isBot: boolean;
  ready: boolean;
  connected: boolean;
  cardCount: number;
}

/** A client's private hand plus cards disclosed during public kitty and laydown reveals. */
export interface RoomView {
  code: string;
  phase: Phase;
  /** The viewer's seat, or null if not seated yet */
  you: Seat | null;
  /** Index is the seat number; null means empty */
  seats: (SeatView | null)[];
  dealer: Seat;
  handNumber: number;
  /** Whose action is awaited. null in lobby/handOver/gameOver and while a finished trick is on display. */
  turn: Seat | null;
  hand: Card[];
  /** Ids of cards in your hand playable right now (only non-empty on your turn in the playing phase) */
  legalCardIds: string[];
  /** Ids of the kitty cards, sent only to the bid winner during the exchange */
  kittyCardIds: string[];
  /** Revealed kitty cards, visible to everyone for a short preview before the exchange. */
  kittyRevealCards: Card[];
  /** All remaining hands, shown face up during a guaranteed laydown. */
  laydown: { seat: Seat; hands: Card[][] } | null;
  biddingHistory: BidAction[];
  highBid: Bid | null;
  trick: Play[];
  /** Set while a complete 4-card trick is being shown before it is collected */
  trickWinner: Seat | null;
  lastTrick: { plays: Play[]; winner: Seat } | null;
  tricksWon: [number, number];
  scores: [number, number];
  history: HandResult[];
  winner: TeamId | null;
}

export type ClientMessage =
  | { type: "join"; code: string; token: string }
  | { type: "sit"; seat: Seat; name: string }
  | { type: "leaveSeat" }
  | { type: "ready"; ready: boolean }
  | { type: "addBot"; seat: Seat }
  | { type: "removeBot"; seat: Seat }
  | { type: "bid"; tricks: number; trump: Trump }
  | { type: "pass" }
  | { type: "discard"; cardIds: string[] }
  | { type: "play"; cardId: string }
  | { type: "nextHand" }
  | { type: "rematch" };

export type ServerMessage =
  | { type: "state"; view: RoomView }
  | { type: "error"; message: string }
  | { type: "notFound" };
