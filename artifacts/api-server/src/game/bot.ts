import {
  KITTY_SIZE,
  MIN_BID,
  TRUMPS,
  cardStrength,
  effectiveSuit,
  isTrumpSuit,
  legalCards,
  teamOf,
  winningPlay,
  type Card,
  type Play,
  type Seat,
  type Trump,
} from "@workspace/game";
import { bid, discard, play, type GameState } from "./engine";

/** Rough count of the tricks a hand can take on its own with this trump. */
function estimate(hand: Card[], trump: Trump): number {
  return hand.reduce((sum, card) => {
    if (isTrumpSuit(trump)) {
      if (effectiveSuit(card, trump) === trump) return sum + (cardStrength(card, trump) >= 99 ? 1 : 0.6);
      return sum + (card.rank === "A" ? 0.6 : 0);
    }
    const [top, second] = trump === "NTH" ? ["A", "K"] : ["9", "10"];
    return sum + (card.rank === top ? 0.95 : card.rank === second ? 0.45 : 0);
  }, 0);
}

/** How much a card is worth holding on to. */
function value(card: Card, trump: Trump): number {
  const isTrump = isTrumpSuit(trump) && effectiveSuit(card, trump) === trump;
  return cardStrength(card, trump) + (isTrump ? 1000 : 0);
}

function chooseBid(state: GameState, seat: Seat): { tricks: number; trump: Trump } | null {
  const hand = state.hands[seat]!;
  const [best] = TRUMPS.map((trump) => ({ trump, score: estimate(hand, trump) })).sort((a, b) => b.score - a.score);
  // Count on help from partner and the kitty.
  const reach = Math.min(11, Math.floor(best!.score + 2.5));
  const needed = state.highBid ? state.highBid.tricks + 1 : MIN_BID;
  const partnerLeads = state.highBid && teamOf(state.highBid.seat) === teamOf(seat);
  // The dealer bids last, so only needs to top the bid. Others bid their full reach to shut rivals out.
  if (needed <= reach && !partnerLeads) return { tricks: seat === state.dealer ? needed : reach, trump: best!.trump };
  if (!state.highBid && seat === state.dealer) return { tricks: MIN_BID, trump: best!.trump };
  return null;
}

function chooseCard(state: GameState, seat: Seat): Card {
  const trump = state.highBid!.trump;
  const legal = legalCards(state.hands[seat]!, state.trick, trump);
  const ascending = [...legal].sort((a, b) => value(a, trump) - value(b, trump));
  const lowest = ascending[0]!;
  const highest = ascending[ascending.length - 1]!;

  if (state.trick.length === 0) {
    const isBidder = teamOf(seat) === teamOf(state.highBid!.seat);
    if (isBidder && value(highest, trump) >= 1000) return highest;
    const boss = legal.find((c) => cardStrength(c, trump) === (trump === "NTL" ? 6 : 5) && value(c, trump) < 1000);
    return boss ?? lowest;
  }

  const current = winningPlay(state.trick, trump);
  if (teamOf(current.seat) === teamOf(seat)) return lowest;
  const winners = ascending.filter((card) => {
    const attempt: Play = { seat, card };
    return winningPlay([...state.trick, attempt], trump) === attempt;
  });
  return winners[0] ?? lowest;
}

export function botAct(state: GameState, seat: Seat): void {
  if (state.phase === "bidding") {
    bid(state, seat, chooseBid(state, seat));
  } else if (state.phase === "exchange") {
    const trump = state.highBid!.trump;
    const weakest = [...state.hands[seat]!].sort((a, b) => value(a, trump) - value(b, trump));
    discard(state, seat, weakest.slice(0, KITTY_SIZE).map((c) => c.id));
  } else if (state.phase === "playing") {
    play(state, seat, chooseCard(state, seat).id);
  }
}
