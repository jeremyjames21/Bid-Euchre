import type { Card, Play, Rank, Seat, Suit, TeamId, Trump } from "./types";

export const SUITS: Suit[] = ["S", "H", "C", "D"];
export const RANKS: Rank[] = ["9", "10", "J", "Q", "K", "A"];
export const TRUMPS: Trump[] = ["S", "H", "C", "D", "NTH", "NTL"];

export const MIN_BID = 1;
export const MAX_BID = 11;
export const HAND_SIZE = 11;
export const KITTY_SIZE = 4;
export const ALL_TRICKS_SCORE = 22;
export const WINNING_SCORE = 52;

export const SUIT_SYMBOL: Record<Suit, string> = { S: "\u2660", H: "\u2665", C: "\u2663", D: "\u2666" };
export const TRUMP_LABEL: Record<Trump, string> = {
  S: "Spades",
  H: "Hearts",
  C: "Clubs",
  D: "Diamonds",
  NTH: "No Trump High",
  NTL: "No Trump Low",
};

const SAME_COLOR: Record<Suit, Suit> = { S: "C", C: "S", H: "D", D: "H" };

export const teamOf = (seat: Seat): TeamId => (seat % 2) as TeamId;
export const nextSeat = (seat: Seat): Seat => ((seat + 1) % 4) as Seat;

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const copy of [0, 1]) {
    for (const suit of SUITS) {
      for (const rank of RANKS) deck.push({ id: `${suit}-${rank}-${copy}`, suit, rank });
    }
  }
  return deck;
}

export function isTrumpSuit(trump: Trump): trump is Suit {
  return trump !== "NTH" && trump !== "NTL";
}

/** The suit a card counts as; the Left Bower belongs to the trump suit. */
export function effectiveSuit(card: Card, trump: Trump): Suit {
  if (isTrumpSuit(trump) && card.rank === "J" && card.suit === SAME_COLOR[trump]) return trump;
  return card.suit;
}

/** Higher wins among cards of the same effective suit. */
export function cardStrength(card: Card, trump: Trump): number {
  if (isTrumpSuit(trump) && card.rank === "J") {
    if (card.suit === trump) return 100;
    if (card.suit === SAME_COLOR[trump]) return 99;
  }
  const index = RANKS.indexOf(card.rank);
  return trump === "NTL" ? RANKS.length - index : index;
}

export function legalCards(hand: Card[], trick: Play[], trump: Trump): Card[] {
  const lead = trick[0];
  if (!lead) return hand;
  const suit = effectiveSuit(lead.card, trump);
  const following = hand.filter((c) => effectiveSuit(c, trump) === suit);
  return following.length > 0 ? following : hand;
}

/** The currently winning play. Ties between identical cards go to the first one played. */
export function winningPlay(trick: Play[], trump: Trump): Play {
  let best = trick[0]!;
  for (const play of trick.slice(1)) {
    const suit = effectiveSuit(play.card, trump);
    const bestSuit = effectiveSuit(best.card, trump);
    const beats =
      suit === bestSuit
        ? cardStrength(play.card, trump) > cardStrength(best.card, trump)
        : isTrumpSuit(trump) && suit === trump;
    if (beats) best = play;
  }
  return best;
}

/** Groups by suit (trump first) with the strongest card first. */
export function sortHand(hand: Card[], trump: Trump | null): Card[] {
  const t: Trump = trump ?? "NTH";
  const suitOrder: Suit[] = ["S", "H", "C", "D"];
  const isRedSuit = (suit: Suit) => suit === "H" || suit === "D";
  let groupOrder = suitOrder;

  if (isTrumpSuit(t)) {
    const remaining = suitOrder.filter((suit) => suit !== t);
    const alternating: Suit[] = [];
    let nextRed = !isRedSuit(t);

    while (remaining.length > 0) {
      let index = remaining.findIndex((suit) => isRedSuit(suit) === nextRed);
      if (index < 0) index = 0;
      alternating.push(remaining.splice(index, 1)[0]!);
      nextRed = !nextRed;
    }
    groupOrder = [t, ...alternating];
  }

  const orderOf = (suit: Suit) => groupOrder.indexOf(suit);
  const rankOf = (c: Card) => {
    const s = effectiveSuit(c, t);
    return orderOf(s);
  };
  return [...hand].sort(
    (a, b) => rankOf(a) - rankOf(b) || cardStrength(b, t) - cardStrength(a, t) || a.id.localeCompare(b.id),
  );
}
