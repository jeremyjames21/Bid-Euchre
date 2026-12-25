import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, History, Layers, WifiOff, X } from "lucide-react";
import type { Card, HandResult, Play, RoomView, Seat, TeamId, Trump } from "@workspace/game";
import { MAX_BID, MIN_BID, TRUMPS, TRUMP_LABEL, WINNING_SCORE, sortHand, teamOf } from "@workspace/game";
import type { GameAction } from "@/lib/useGameRoom";
import { CardBack, PlayingCard, TrumpMark } from "@/components/playing-card";
import { cn } from "@/lib/utils";

type Send = (a: GameAction) => void;
const SEATS: Seat[] = [0, 1, 2, 3];

function useNames(view: RoomView) {
  const name = (s: Seat) => view.seats[s]?.name ?? `Seat ${s + 1}`;
  const teamName = (t: TeamId) => `${name(t as Seat)} & ${name((t + 2) as Seat)}`;
  return { name, teamName };
}

export function GameTable({ view, send }: { view: RoomView; send: Send }) {
  const base: Seat = view.you ?? 0;
  const rel = (s: Seat) => ((s - base + 4) % 4) as 0 | 1 | 2 | 3;
  const { name, teamName } = useNames(view);
  const [showHistory, setShowHistory] = useState(false);
  const [showLast, setShowLast] = useState(false);
  const trump = view.highBid?.trump ?? null;
  const myTeam: TeamId | null = view.you !== null ? teamOf(view.you) : null;
  const seatAt = (r: number) => ((base + r) % 4) as Seat;

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-y-auto overflow-x-hidden">
      {/* Top rail: score, trump, bid */}
      <header className="rail relative z-20 flex items-center gap-2 px-2 py-1.5 shadow-lg sm:gap-3 sm:px-4 sm:py-2">
        <ScorePlate view={view} myTeam={myTeam} teamName={teamName} />
        <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
          <TrumpIndicator trump={trump} />
          <BidBadge view={view} name={name} />
          <button
            onClick={() => setShowHistory(true)}
            data-testid="button-history"
            aria-label="Score history"
            className="shrink-0 rounded-lg border border-cream/20 p-2 text-cream/80 hover:text-cream"
          >
            <History className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Felt */}
      <main
        className={cn(
          "relative flex-1",
          view.phase === "playing" || view.phase === "kittyReveal" || view.phase === "laydown"
            ? "min-h-[12.5rem]"
            : "min-h-0",
        )}
      >
        <div className="absolute left-1/2 top-2 -translate-x-1/2">
          <SeatPlate view={view} seat={seatAt(2)} />
        </div>
        <div className="absolute left-1 top-[38%] -translate-y-1/2 sm:left-4">
          <SeatPlate view={view} seat={seatAt(1)} />
        </div>
        <div className="absolute right-1 top-[38%] -translate-y-1/2 sm:right-4">
          <SeatPlate view={view} seat={seatAt(3)} />
        </div>

        {view.phase === "kittyReveal" && <KittyReveal view={view} name={name} />}
        {view.phase === "laydown" && view.laydown && <LaydownTable view={view} name={name} />}
        <TrickArea view={view} rel={rel} trump={trump} name={name} />

        {view.lastTrick && (
          <button
            onClick={() => setShowLast(true)}
            data-testid="button-last-trick"
            className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-felt-deep/70 px-3 py-1.5 text-xs text-cream/80 hover:text-cream"
          >
            <Layers className="h-3.5 w-3.5" /> Last trick
          </button>
        )}
        <div className="absolute bottom-2 right-2 rounded-full bg-felt-deep/70 px-3 py-1.5 font-mono text-[11px] text-cream/70">
          Hand {view.handNumber}
        </div>
      </main>

      {/* Its own strip between the table and your hand, so it covers neither. */}
      {view.phase === "playing" && (
        <div className="flex h-12 shrink-0 items-center justify-center px-2">
          {view.trickWinner !== null && (
            <span className="max-w-full truncate rounded-full border-2 border-cream bg-brass px-4 py-1 text-sm font-bold text-ink shadow-lg sm:px-5 sm:text-lg" data-testid="text-trick-winner">
              {view.trickWinner === view.you ? "You take the trick" : `${name(view.trickWinner)} takes the trick`}
            </span>
          )}
        </div>
      )}

      <BottomPanel view={view} send={send} name={name} />

      <AnimatePresence>
        {showHistory && (
          <Modal onClose={() => setShowHistory(false)} title="Score sheet">
            <ScoreSheet view={view} teamName={teamName} name={name} />
          </Modal>
        )}
        {showLast && view.lastTrick && (
          <Modal onClose={() => setShowLast(false)} title={`Last trick to ${name(view.lastTrick.winner)}`}>
            <div className="flex flex-wrap justify-center gap-3 py-2">
              {view.lastTrick.plays.map((p) => (
                <div key={p.card.id} className="flex flex-col items-center gap-1">
                  <PlayingCard card={p.card} trump={trump} highlight={p.seat === view.lastTrick!.winner} />
                  <span className="max-w-16 truncate text-xs text-ink/70">{name(p.seat)}</span>
                </div>
              ))}
            </div>
          </Modal>
        )}
        {view.phase === "handOver" && <HandOver view={view} send={send} teamName={teamName} name={name} />}
        {view.phase === "gameOver" && <GameOver view={view} send={send} teamName={teamName} myTeam={myTeam} />}
      </AnimatePresence>
    </div>
  );
}

/* ---------- rail pieces ---------- */

function ScorePlate({
  view,
  myTeam,
  teamName,
}: {
  view: RoomView;
  myTeam: TeamId | null;
  teamName: (t: TeamId) => string;
}) {
  const showTricks = view.phase === "playing" || view.phase === "exchange";
  return (
    <div className="flex shrink-0 gap-1.5 sm:gap-2" data-testid="scoreboard">
      {([0, 1] as TeamId[]).map((t) => (
        <div
          key={t}
          className={cn(
            "min-w-0 rounded-lg px-2 py-1 sm:px-3",
            t === myTeam ? "bg-cream text-ink" : "bg-ink/40 text-cream",
          )}
          title={teamName(t)}
        >
          <div className="max-w-[3.75rem] truncate text-[10px] font-semibold uppercase tracking-wider opacity-70 sm:max-w-40">
            {t === myTeam ? "Us" : myTeam === null ? teamName(t) : "Them"}
          </div>
          <div className="flex items-baseline gap-1.5 font-mono">
            <span className="text-lg font-bold leading-none" data-testid={`text-score-${t}`}>
              {view.scores[t]}
            </span>
            <span className="text-[10px] opacity-60">/{WINNING_SCORE}</span>
          </div>
            {showTricks && (
              <span
                className={cn("mt-1 inline-block whitespace-nowrap rounded px-1 text-[11px] font-bold", t === myTeam ? "bg-felt text-cream" : "bg-cream/15")}
                data-testid={`text-tricks-${t}`}
              >
                {view.tricksWon[t]} {view.tricksWon[t] === 1 ? "trick" : "tricks"}
              </span>
            )}
        </div>
      ))}
    </div>
  );
}

function TrumpIndicator({ trump }: { trump: Trump | null }) {
  return (
    <div
      className="flex shrink-0 items-center gap-1.5 rounded-lg bg-cream px-2 py-1 text-ink"
      data-testid="status-trump"
      title={trump ? `Trump: ${TRUMP_LABEL[trump]}` : "No trump called yet"}
    >
      <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-ink/60 sm:inline">Trump</span>
      {trump ? (
        <TrumpMark trump={trump} className="text-xl leading-none" />
      ) : (
        <span className="text-lg leading-none text-ink/30">?</span>
      )}
    </div>
  );
}

function BidBadge({ view, name }: { view: RoomView; name: (s: Seat) => string }) {
  const b = view.highBid;
  if (!b) {
    return (
      <div className="hidden rounded-lg border border-cream/20 px-2 py-1 text-xs text-cream/60 sm:block">No bid yet</div>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-brass/60 bg-ink/30 px-2 py-1" data-testid="status-bid">
      <span className="font-mono text-lg font-bold leading-none text-brass">{b.tricks}</span>
      <div className="min-w-0 leading-tight">
        <div className="max-w-16 truncate text-[11px] font-semibold sm:max-w-28">{name(b.seat)}</div>
        <div className="hidden text-[10px] text-cream/60 sm:block">{TRUMP_LABEL[b.trump]}</div>
      </div>
    </div>
  );
}

/* ---------- seats ---------- */

function bidText(view: RoomView, seat: Seat): string | null {
  if (view.phase !== "bidding") return null;
  const acts = view.biddingHistory.filter((a) => a.seat === seat);
  const last = acts[acts.length - 1];
  if (!last) return null;
  return last.bid ? `${last.bid.tricks} ${TRUMP_LABEL[last.bid.trump]}` : "Pass";
}

function SeatPlate({ view, seat, compact }: { view: RoomView; seat: Seat; compact?: boolean }) {
  const s = view.seats[seat];
  const turn = view.turn === seat;
  const bid = bidText(view, seat);
  const partner = view.you !== null && seat !== view.you && teamOf(seat) === teamOf(view.you);
  return (
    <div className="flex flex-col items-center gap-1" data-testid={`plate-seat-${seat}`}>
      {!compact && s && s.cardCount > 0 && (
        <div className="flex">
          {Array.from({ length: Math.min(s.cardCount, 6) }).map((_, i) => (
            <CardBack key={i} className={cn("h-8 w-6", i > 0 && "-ml-4")} />
          ))}
        </div>
      )}
      <div
        className={cn(
          "relative flex max-w-28 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shadow sm:max-w-40 sm:text-sm",
          turn ? "bg-brass text-ink" : "bg-ink/55 text-cream",
          s && !s.connected && !s.isBot && "opacity-60",
        )}
      >
        {turn && <span className="turn-pulse absolute -inset-1 rounded-full border-2 border-brass" />}
        {s?.isBot && <Bot className="h-3.5 w-3.5 shrink-0" />}
        {s && !s.connected && !s.isBot && <WifiOff className="h-3.5 w-3.5 shrink-0" />}
        <span className="truncate">{s?.name ?? "Empty"}</span>
        {view.dealer === seat && (
          <span
            className="ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-cream text-[9px] font-bold text-ink"
            title="Dealer"
          >
            D
          </span>
        )}
        {!compact && s && <span className="font-mono text-[10px] opacity-60">{s.cardCount}</span>}
      </div>
      {partner && !compact && <span className="text-[10px] uppercase tracking-widest text-cream/50">Partner</span>}
      {bid && (
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-[11px] font-semibold",
            bid === "Pass" ? "bg-ink/40 text-cream/60" : "bg-cream text-ink",
          )}
          data-testid={`text-bid-${seat}`}
        >
          {bid}
        </span>
      )}
    </div>
  );
}

function KittyReveal({ view, name }: { view: RoomView; name: (seat: Seat) => string }) {
  return (
    <div
      className="absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 px-2 text-center"
      data-testid="kitty-reveal"
    >
      <p className="mb-3 inline-block rounded-full bg-felt-deep/90 px-4 py-1.5 text-sm font-semibold text-cream shadow">
        The kitty — {name(view.highBid!.seat)} won the bid
      </p>
      <div className="flex justify-center gap-2">
        {view.kittyRevealCards.map((card, index) => (
          <motion.div
            key={card.id}
            initial={{ rotateY: -90, opacity: 0, scale: 0.85 }}
            animate={{ rotateY: 0, opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: index * 0.18, ease: "easeOut" }}
            style={{ perspective: 800, backfaceVisibility: "hidden" }}
          >
            <PlayingCard card={card} trump={view.highBid!.trump} size="md" />
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function LaydownTable({ view, name }: { view: RoomView; name: (seat: Seat) => string }) {
  const hands = view.laydown?.hands ?? [];
  return (
    <div
      className="absolute inset-x-2 top-1/2 z-10 max-h-[90%] -translate-y-1/2 overflow-y-auto rounded-xl bg-felt-deep/80 p-2 sm:p-3"
      data-testid="laydown-table"
    >
      <p className="mb-2 text-center text-sm font-bold text-brass sm:text-base">
        {name(view.laydown!.seat)} lays down — every remaining trick is theirs
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {hands.map((cards, seat) => (
          <div key={seat} className="rounded-lg bg-felt/70 p-1.5">
            <p className="mb-1 truncate text-center text-[10px] font-semibold text-cream sm:text-xs">
              {name(seat as Seat)}
            </p>
            <div className="flex flex-wrap justify-center gap-0.5">
              {cards.map((card) => (
                <PlayingCard key={card.id} card={card} trump={view.highBid!.trump} size="sm" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- trick ---------- */

/** Which side of the centre each relative seat plays to. */
const OFFSET: Record<number, { x: number; y: number; rot: number }> = {
  0: { x: 0, y: 1, rot: -3 },
  1: { x: -1, y: 0, rot: 4 },
  2: { x: 0, y: -1, rot: 2 },
  3: { x: 1, y: 0, rot: -4 },
};

function TrickArea({
  view,
  rel,
  trump,
  name,
}: {
  view: RoomView;
  rel: (s: Seat) => number;
  trump: Trump | null;
  name: (s: Seat) => string;
}) {
  // Shrinks and lowers the played cards on short windows so none are cut off.
  const area = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(400);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setHeight(e!.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Card size matches PlayingCard "md"; the offsets keep all four from overlapping.
  const wide = window.matchMedia("(min-width: 640px)").matches;
  const card = wide ? { w: 88, h: 124, dx: 98, dy: 67 } : { w: 64, h: 92, dx: 70, dy: 50 };
  const spread = card.dy * 2 + card.h;
  // 80px is the partner nameplate.
  const scale = Math.min(wide ? 1.25 : 1.1, Math.max(0.5, (height - 80) / spread));
  const top = Math.max(height * 0.42, 80 + (spread / 2) * scale);

  return (
    <div ref={area} className="pointer-events-none absolute inset-0">
    <div className="absolute left-1/2 h-0 w-0" style={{ top, transform: `scale(${scale})` }} data-testid="area-trick">
      <AnimatePresence>
        {view.trick.map((p: Play) => {
          const o = OFFSET[rel(p.seat)]!;
          const at = { x: o.x * card.dx - card.w / 2, y: o.y * card.dy - card.h / 2 };
          const win = view.trickWinner === p.seat;
          return (
            <motion.div
              key={p.card.id}
              initial={{ opacity: 0, x: at.x + o.x * 180, y: at.y + o.y * 180, rotate: 0 }}
              animate={{ opacity: 1, x: at.x, y: at.y, rotate: o.rot, scale: win ? 1.08 : 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="absolute left-0 top-0"
              style={{ zIndex: win ? 10 : 1 }}
            >
              <PlayingCard card={p.card} trump={trump} highlight={win} />
            </motion.div>
          );
        })}
      </AnimatePresence>
      {view.phase === "exchange" && (
        <div className="absolute left-1/2 top-0 w-56 -translate-x-1/2 -translate-y-1/2 text-center text-sm text-cream/70">
          {name(view.highBid!.seat)} is picking up the kitty
        </div>
      )}
    </div>
    </div>
  );
}

/* ---------- bottom: prompt + hand ---------- */

function BottomPanel({ view, send, name }: { view: RoomView; send: Send; name: (s: Seat) => string }) {
  const you = view.you;
  const trump = view.highBid?.trump ?? null;
  const myTurn = you !== null && view.turn === you;
  const [previewTrump, setPreviewTrump] = useState<Trump | null>(null);
  const isExchange = view.phase === "exchange" && you !== null && view.highBid?.seat === you;
  const [selected, setSelected] = useState<string[]>([]);

  // Clear selection when the situation changes
  useEffect(() => {
    setSelected([]);
    setPreviewTrump(null);
  }, [view.phase, view.turn, view.handNumber, view.trick.length]);

  const handTrump = view.phase === "bidding" && myTurn ? (previewTrump ?? trump) : trump;
  const sorted = useMemo(() => sortHand(view.hand, handTrump), [view.hand, handTrump]);
  const legal = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);
  const kitty = useMemo(() => new Set(view.kittyCardIds), [view.kittyCardIds]);
  const playing = view.phase === "playing" && myTurn;

  const tap = (card: Card) => {
    if (isExchange) {
      setSelected((s) => (s.includes(card.id) ? s.filter((x) => x !== card.id) : s.length < 4 ? [...s, card.id] : s));
      return;
    }
    if (!playing || !legal.has(card.id)) return;
    if (selected[0] === card.id) {
      send({ type: "play", cardId: card.id });
      setSelected([]);
    } else setSelected([card.id]);
  };

  let prompt: ReactNode = null;
  let action: ReactNode = null;
  const waitingOn = view.turn !== null ? name(view.turn) : null;

  if (you === null) {
    prompt = <span>You're watching. Seats open up between games.</span>;
  } else if (view.phase === "bidding") {
    prompt = myTurn ? <b>Your bid.</b> : <span>{waitingOn} is bidding...</span>;
  } else if (view.phase === "kittyReveal") {
    prompt = <span>The winning bid is in. Everyone is seeing the kitty.</span>;
  } else if (view.phase === "laydown") {
    prompt = <span>Laydown. The remaining tricks are secured.</span>;
  } else if (view.phase === "exchange") {
    if (isExchange) {
      prompt = (
        <span>
          <b>You won the bid.</b> Bury 4 cards ({selected.length}/4)
        </span>
      );
      action = (
        <button
          disabled={selected.length !== 4}
          onClick={() => send({ type: "discard", cardIds: selected })}
          data-testid="button-discard"
          className="rounded-lg bg-brass px-4 py-2 font-semibold text-ink disabled:opacity-40"
        >
          Bury these 4
        </button>
      );
    } else prompt = <span>Waiting on {name(view.highBid!.seat)} to bury 4 cards...</span>;
  } else if (view.phase === "playing") {
    if (myTurn) {
      prompt = (
        <span>
          <b>{view.trick.length === 0 ? "Your lead." : "Your play."}</b>{" "}
          <span className="text-cream/70">Tap a card, tap again to play.</span>
        </span>
      );
      if (selected[0])
        action = (
          <button
            onClick={() => {
              send({ type: "play", cardId: selected[0]! });
              setSelected([]);
            }}
            data-testid="button-play-card"
            className="rounded-lg bg-brass px-5 py-2 font-semibold text-ink"
          >
            Play
          </button>
        );
    } else if (waitingOn) prompt = <span>{waitingOn} to play...</span>;
  }

  return (
    <section
      className={cn(
        "relative z-10 border-t-4 border-rail bg-felt-deep/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2",
        (myTurn || isExchange) && "border-brass",
      )}
    >
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-1 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          {you !== null && <SeatPlate view={view} seat={you} compact />}
          <p className="min-w-0 text-sm leading-snug" data-testid="text-prompt">
            {prompt}
          </p>
        </div>
        {action}
      </div>

      {view.phase === "bidding" && <BidOrder view={view} name={name} />}

      {view.phase === "bidding" && myTurn && you !== null && (
        <BidPanel view={view} send={send} you={you} trump={previewTrump} onTrumpChange={setPreviewTrump} />
      )}

      {sorted.length > 0 && view.phase !== "laydown" && (
        <Hand
          cards={sorted}
          trump={trump}
          selected={selected}
          isDim={(c) => (playing ? !legal.has(c.id) : false)}
          tagFor={(c) => (kitty.has(c.id) ? "kitty" : undefined)}
          onTap={tap}
          interactive={playing || isExchange}
        />
      )}
    </section>
  );
}

function Hand({
  cards,
  trump,
  selected,
  isDim,
  tagFor,
  onTap,
  interactive,
}: {
  cards: Card[];
  trump: Trump | null;
  selected: string[];
  isDim: (c: Card) => boolean;
  tagFor: (c: Card) => string | undefined;
  onTap: (c: Card) => void;
  interactive: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cardW = width >= 640 ? 88 : 64;
  const twoRows = width < 640 && cards.length > 8;
  const rows = twoRows ? [cards.slice(0, Math.ceil(cards.length / 2)), cards.slice(Math.ceil(cards.length / 2))] : [cards];

  return (
    <div ref={ref} className="mx-auto max-w-4xl pt-3" data-testid="hand">
      {rows.map((row, ri) => {
        const step = row.length > 1 ? Math.min(cardW + 6, (width - cardW - 8) / (row.length - 1)) : 0;
        return (
          <div key={ri} className={cn("flex justify-center", ri > 0 && "-mt-7")}>
            <AnimatePresence initial={false}>
              {row.map((c, i) => {
                const sel = selected.includes(c.id);
                const dim = isDim(c);
                return (
                  <motion.button
                    key={c.id}
                    layout
                    initial={{ opacity: 0, y: 40 }}
                    animate={{ opacity: 1, y: sel ? -18 : 0 }}
                    exit={{ opacity: 0, y: -60 }}
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    onClick={() => onTap(c)}
                    disabled={!interactive || dim}
                    data-testid={`button-card-${c.id}`}
                    className="relative shrink-0 touch-manipulation disabled:cursor-default"
                    style={{
                      marginLeft: i === 0 ? 0 : step - cardW,
                      zIndex: tagFor(c) ? 100 + i : i + 1,
                    }}
                  >
                    <PlayingCard
                      card={c}
                      trump={trump}
                      dim={dim}
                      highlight={sel}
                      tag={tagFor(c)}
                      className={cn(interactive && !dim && !sel && "hover:-translate-y-1")}
                    />
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- bidding ---------- */

/** Every seat in bidding order (left of the dealer first), with what they called. */
function BidOrder({ view, name }: { view: RoomView; name: (s: Seat) => string }) {
  const order = [1, 2, 3, 4].map((i) => ((view.dealer + i) % 4) as Seat);
  return (
    <ol className="mx-auto mb-2 grid max-w-xl grid-cols-4 gap-1" aria-label="Bids so far" data-testid="list-bids">
      {order.map((seat) => {
        const act = view.biddingHistory.find((a) => a.seat === seat);
        const high = view.highBid?.seat === seat;
        const turn = view.turn === seat;
        return (
          <li
            key={seat}
            className={cn(
              "min-w-0 rounded-md px-1 py-1 text-center leading-tight",
              act?.bid ? "bg-cream text-ink" : "bg-ink/40 text-cream",
              (high || turn) && "ring-2 ring-brass",
            )}
            data-testid={`item-bid-${seat}`}
          >
            <div className="truncate text-[10px] opacity-70">{seat === view.you ? "You" : name(seat)}</div>
            <div className="flex items-center justify-center gap-1 text-xs font-bold">
              {act?.bid ? (
                <>
                  {act.bid.tricks}
                  <TrumpMark trump={act.bid.trump} />
                  <span className="sr-only">{TRUMP_LABEL[act.bid.trump]}</span>
                </>
              ) : act ? (
                "Pass"
              ) : turn ? (
                "Bidding"
              ) : (
                <span className="opacity-50">Waiting</span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function BidPanel({
  view,
  send,
  you,
  trump,
  onTrumpChange,
}: {
  view: RoomView;
  send: Send;
  you: Seat;
  trump: Trump | null;
  onTrumpChange: (trump: Trump | null) => void;
}) {
  const minTricks = Math.max(MIN_BID, (view.highBid?.tricks ?? MIN_BID - 1) + 1);
  const [tricks, setTricks] = useState(minTricks);
  const canBid = minTricks <= MAX_BID;
  const mustBid = view.highBid === null && view.dealer === you;
  const t = Math.max(tricks, minTricks);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto mb-1 max-w-xl rounded-xl bg-cream p-3 text-ink shadow-xl"
      data-testid="panel-bid"
    >
      {canBid && (
        <>
          <div className="text-[10px] font-semibold uppercase tracking-widest text-ink/60">Tricks</div>
          <div className="mt-1 grid grid-cols-6 gap-1 sm:grid-cols-11">
            {Array.from({ length: MAX_BID - MIN_BID + 1 }, (_, i) => MIN_BID + i).map((n) => (
              <button
                key={n}
                disabled={n < minTricks}
                onClick={() => setTricks(n)}
                data-testid={`button-tricks-${n}`}
                className={cn(
                  "rounded-md py-2 font-mono text-sm font-bold disabled:opacity-25",
                  t === n ? "bg-felt text-cream" : "bg-ink/5",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="mt-3 text-[10px] font-semibold uppercase tracking-widest text-ink/60">Trump</div>
          <div className="mt-1 grid grid-cols-3 gap-1 sm:grid-cols-6">
            {TRUMPS.map((tr) => (
              <button
                key={tr}
                onClick={() => onTrumpChange(tr)}
                data-testid={`button-trump-${tr}`}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-md py-2 text-xs font-semibold",
                  trump === tr ? "bg-felt text-cream ring-2 ring-brass" : "bg-ink/5",
                )}
              >
                <TrumpMark trump={tr} className={cn("text-base", trump === tr && "text-cream")} />
                <span className="sm:hidden">{TRUMP_LABEL[tr].replace("No Trump ", "")}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="mt-3 flex gap-2">
        <button
          disabled={mustBid}
          onClick={() => send({ type: "pass" })}
          data-testid="button-pass"
          className="flex-1 rounded-lg border border-ink/20 py-2.5 font-semibold disabled:opacity-35"
          title={mustBid ? "Everyone passed. The dealer has to bid." : undefined}
        >
          Pass
        </button>
        {canBid && (
          <button
            disabled={!trump}
            onClick={() => trump && send({ type: "bid", tricks: t, trump })}
            data-testid="button-bid"
            className="flex-[2] rounded-lg bg-felt py-2.5 font-semibold text-cream disabled:opacity-40"
          >
            {trump ? `Bid ${t} ${TRUMP_LABEL[trump]}` : "Choose a trump"}
          </button>
        )}
      </div>
      {mustBid && <p className="mt-2 text-xs text-crimson">Everyone passed. Dealer is stuck: you have to bid.</p>}
    </motion.div>
  );
}

/* ---------- overlays ---------- */

function Modal({ title, onClose, children }: { title: string; onClose?: () => void; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/60 p-3 sm:items-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-cream p-5 text-ink shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          {onClose && (
            <button onClick={onClose} aria-label="Close" data-testid="button-close-modal" className="rounded p-1 hover:bg-ink/5">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function ScoreSheet({
  view,
  teamName,
  name,
}: {
  view: RoomView;
  teamName: (t: TeamId) => string;
  name: (s: Seat) => string;
}) {
  if (view.history.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-ink/20 p-6 text-center text-sm text-ink/60">
        No hands scored yet. The sheet fills in after the first hand.
      </div>
    );
  }
  return (
    <table className="w-full text-sm" data-testid="table-history">
      <thead>
        <tr className="text-left text-[10px] uppercase tracking-wider text-ink/50">
          <th className="pb-2">#</th>
          <th className="pb-2">Bid</th>
          <th className="pb-2 text-right" title={teamName(0)}>{teamName(0)}</th>
          <th className="pb-2 text-right" title={teamName(1)}>{teamName(1)}</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {view.history.map((h) => (
          <tr key={h.handNumber} className="border-t border-ink/10">
            <td className="py-1.5">{h.handNumber}</td>
            <td className="py-1.5 font-sans">
              <span className={h.made ? "" : "text-crimson"}>
                {name(h.bid.seat)} {h.bid.tricks} <TrumpMark trump={h.bid.trump} />
              </span>
            </td>
            {[0, 1].map((t) => (
              <td key={t} className="py-1.5 text-right">
                <span className="text-ink/50">{h.delta[t]! > 0 ? `+${h.delta[t]}` : h.delta[t]}</span>{" "}
                <b>{h.scores[t]}</b>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HandSummary({ h, teamName, name }: { h: HandResult; teamName: (t: TeamId) => string; name: (s: Seat) => string }) {
  const bt = teamOf(h.bid.seat);
  return (
    <div>
      <p className="text-ink/70">
        {name(h.bid.seat)} bid {h.bid.tricks} in {TRUMP_LABEL[h.bid.trump]}
      </p>
      <p className={cn("font-display mt-1 text-3xl font-black", h.made ? "text-felt" : "text-crimson")}>
        {h.made ? "Made it." : "Set."}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {([0, 1] as TeamId[]).map((t) => (
          <div key={t} className={cn("rounded-xl p-3", t === bt ? "bg-felt text-cream" : "bg-ink/5")}>
            <div className="truncate text-xs opacity-70">{teamName(t)}</div>
            <div className="mt-1 font-mono text-sm">{h.tricksWon[t]} tricks</div>
            <div className="font-mono text-2xl font-bold">
              {h.delta[t] > 0 ? `+${h.delta[t]}` : h.delta[t]}
            </div>
            <div className="font-mono text-xs opacity-70">Total {h.scores[t]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function HandOver({
  view,
  send,
  teamName,
  name,
}: {
  view: RoomView;
  send: Send;
  teamName: (t: TeamId) => string;
  name: (s: Seat) => string;
}) {
  const h = view.history[view.history.length - 1];
  return (
    <Modal title={`Hand ${h?.handNumber ?? view.handNumber} is in`}>
      {h && <HandSummary h={h} teamName={teamName} name={name} />}
      {view.you !== null ? (
        <button
          onClick={() => send({ type: "nextHand" })}
          data-testid="button-next-hand"
          className="mt-5 w-full rounded-xl bg-brass py-3 font-semibold text-ink"
        >
          Deal next hand
        </button>
      ) : (
        <p className="mt-5 text-center text-sm text-ink/60">Waiting for a player to deal.</p>
      )}
    </Modal>
  );
}

function GameOver({
  view,
  send,
  teamName,
  myTeam,
}: {
  view: RoomView;
  send: Send;
  teamName: (t: TeamId) => string;
  myTeam: TeamId | null;
}) {
  const w = view.winner ?? 0;
  const mine = myTeam === w;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-felt-deep/90 p-5 text-cream"
    >
      <div className="relative w-full max-w-md text-center">
        <motion.p
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="font-mono text-xs uppercase tracking-[0.3em] text-brass"
        >
          First to {WINNING_SCORE}
        </motion.p>
        <motion.h2
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.15, type: "spring" }}
          className="font-display mt-3 text-5xl font-black leading-none"
        >
          {myTeam === null ? "Game!" : mine ? "You took it." : "Good game."}
        </motion.h2>
        <p className="mt-3 text-lg" data-testid="text-winner">
          {teamName(w)} win {view.scores[w]} to {view.scores[(1 - w) as TeamId]}
        </p>
        <div className="mt-6 flex justify-center">
          {(["H", "S", "D", "C"] as const).map((s, i) => (
            <motion.div
              key={s}
              initial={{ y: 40, rotate: 0, opacity: 0 }}
              animate={{ y: 0, rotate: (i - 1.5) * 12, opacity: 1 }}
              transition={{ delay: 0.3 + i * 0.08 }}
              className="-mx-2 origin-bottom"
            >
              <PlayingCard card={{ id: s, suit: s, rank: "J" }} size="lg" />
            </motion.div>
          ))}
        </div>
        {view.you !== null && (
          <button
            onClick={() => send({ type: "rematch" })}
            data-testid="button-rematch"
            className="mt-8 w-full rounded-xl bg-brass py-3.5 text-lg font-semibold text-ink"
          >
            Play again
          </button>
        )}
      </div>
    </motion.div>
  );
}

export { SEATS };
