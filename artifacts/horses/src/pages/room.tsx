import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, Check, Copy, LogOut, UserPlus, WifiOff, X } from "lucide-react";
import type { RoomView, Seat } from "@workspace/game";
import { useGameRoom, type GameAction } from "@/lib/useGameRoom";
import { GameTable } from "@/components/game-table";
import { cn } from "@/lib/utils";

const NAME_KEY = "horses-name";

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const { view, status, error, send } = useGameRoom(code);

  if (status === "notFound") {
    return (
      <div className="felt flex min-h-[100dvh] items-center justify-center p-6 text-cream">
        <div className="relative max-w-sm text-center">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-brass">Room {code}</p>
          <h1 className="font-display mt-3 text-4xl font-bold">Nobody's at this table.</h1>
          <p className="mt-3 text-cream/75">The code might be mistyped, or the game packed up a while ago.</p>
          <Link
            href="/"
            data-testid="link-home"
            className="mt-8 inline-block rounded-xl bg-brass px-5 py-3 font-semibold text-ink"
          >
            Start a new game
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="felt min-h-[100dvh] text-cream">
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed left-1/2 top-3 z-50 -translate-x-1/2 rounded-lg bg-crimson px-4 py-2 text-sm font-medium text-cream shadow-lg"
            data-testid="status-error"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>
      {status === "reconnecting" && (
        <div
          className="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink/90 px-4 py-1.5 text-xs text-cream"
          data-testid="status-reconnecting"
        >
          <WifiOff className="h-3.5 w-3.5 text-brass" /> Reconnecting, your seat is held
        </div>
      )}
      {!view ? (
        <LoadingTable code={code} />
      ) : view.phase === "lobby" ? (
        <Lobby view={view} send={send} />
      ) : (
        <GameTable view={view} send={send} />
      )}
    </div>
  );
}

function LoadingTable({ code }: { code: string }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-6">
      <div className="grid grid-cols-3 grid-rows-3 gap-3">
        {[1, 3, 5, 7].map((i) => (
          <div
            key={i}
            className="h-14 w-24 animate-pulse rounded-xl bg-cream/10"
            style={{ gridColumn: (i % 3) + 1, gridRow: Math.floor(i / 3) + 1 }}
          />
        ))}
      </div>
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-cream/60">Pulling up a chair at {code}</p>
    </div>
  );
}

function Lobby({ view, send }: { view: RoomView; send: (a: GameAction) => void }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    localStorage.setItem(NAME_KEY, name);
  }, [name]);

  const me = view.you !== null ? view.seats[view.you] : null;
  const trimmed = name.trim();
  const filled = view.seats.filter(Boolean).length;
  const readyCount = view.seats.filter((s) => s?.ready).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  // Seat layout: 0 bottom, 1 left, 2 top, 3 right (partners across)
  const pos: Record<Seat, string> = {
    0: "col-start-2 row-start-3",
    1: "col-start-1 row-start-2",
    2: "col-start-2 row-start-1",
    3: "col-start-3 row-start-2",
  };

  return (
    <div className="relative mx-auto flex min-h-[100dvh] max-w-3xl flex-col px-4 py-6">
      <header className="flex items-center justify-between">
        <Link href="/" className="font-display text-2xl font-black" data-testid="link-home">
          Double-Deck Bid Euchre
        </Link>
        <button
          onClick={copy}
          data-testid="button-copy-link"
          className="flex items-center gap-2 rounded-full border border-cream/30 px-3 py-1.5 text-sm"
        >
          {copied ? <Check className="h-4 w-4 text-brass" /> : <Copy className="h-4 w-4" />}
          <span className="font-mono tracking-widest">{view.code}</span>
          <span className="hidden text-cream/60 sm:inline">{copied ? "Link copied" : "Copy invite link"}</span>
        </button>
      </header>

      <div className="mt-8">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Pull up a chair.</h1>
        <p className="mt-1 text-cream/70">
          Partners sit across from each other. The cards go out when all four seats are ready.
        </p>
      </div>

      <label className="mt-6 block max-w-xs">
        <span className="text-xs font-semibold uppercase tracking-widest text-brass">Your name</span>
        <input
          data-testid="input-name"
          value={name}
          maxLength={16}
          onChange={(e) => setName(e.target.value)}
          placeholder="Grandma June"
          className="mt-1 w-full rounded-lg border border-cream/25 bg-felt-deep/60 px-3 py-2.5 text-cream placeholder:text-cream/35 focus:border-brass focus:outline-none"
        />
      </label>

      <div className="mt-6 grid grid-cols-3 grid-rows-3 gap-2 sm:gap-4">
        <div className="col-start-2 row-start-2 flex items-center justify-center rounded-full border border-cream/10 bg-felt-deep/40 text-center font-mono text-[10px] uppercase leading-relaxed tracking-widest text-cream/50">
          {filled}/4 seated
          <br />
          {readyCount}/4 ready
        </div>
        {([0, 1, 2, 3] as Seat[]).map((seat) => {
          const s = view.seats[seat];
          const mine = view.you === seat;
          return (
            <div
              key={seat}
              data-testid={`seat-${seat}`}
              className={cn(
                pos[seat],
                "flex min-h-28 flex-col justify-between rounded-xl border p-2.5 sm:p-3",
                seat % 2 === 0 ? "border-brass/40" : "border-cream/25",
                mine ? "bg-cream text-ink" : "bg-felt-deep/50",
              )}
            >
              <span className={cn("text-[10px] font-semibold uppercase tracking-widest", mine ? "text-ink/60" : "text-cream/50")}>
                {seat % 2 === 0 ? "Team North-South" : "Team East-West"}
              </span>
              {s ? (
                <>
                  <div className="flex items-center gap-1.5 truncate font-semibold">
                    {s.isBot && <Bot className="h-4 w-4 shrink-0" />}
                    <span className="truncate" data-testid={`text-seat-name-${seat}`}>{s.name}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className={cn("text-xs", s.ready ? (mine ? "text-felt" : "text-brass") : "opacity-60")}>
                      {s.ready ? "Ready" : s.connected ? "Not ready" : "Away"}
                    </span>
                    {s.isBot && view.you !== null && (
                      <button
                        onClick={() => send({ type: "removeBot", seat })}
                        data-testid={`button-remove-bot-${seat}`}
                        className="rounded p-1 opacity-70 hover:opacity-100"
                        aria-label="Remove bot"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    {mine && (
                      <button
                        onClick={() => send({ type: "leaveSeat" })}
                        data-testid="button-leave-seat"
                        className="rounded p-1 opacity-70 hover:opacity-100"
                        aria-label="Leave seat"
                      >
                        <LogOut className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <button
                    disabled={!trimmed}
                    onClick={() => send({ type: "sit", seat, name: trimmed })}
                    data-testid={`button-sit-${seat}`}
                    className="flex items-center justify-center gap-1 rounded-lg bg-brass py-1.5 text-sm font-semibold text-ink disabled:opacity-40"
                  >
                    <UserPlus className="h-4 w-4" /> Sit
                  </button>
                  <button
                    onClick={() => send({ type: "addBot", seat })}
                    data-testid={`button-add-bot-${seat}`}
                    className="flex items-center justify-center gap-1 rounded-lg border border-cream/25 py-1 text-xs"
                  >
                    <Bot className="h-3.5 w-3.5" /> Add bot
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-6 flex flex-col items-center gap-2 pb-6">
        {me ? (
          <button
            onClick={() => send({ type: "ready", ready: !me.ready })}
            data-testid="button-ready"
            className={cn(
              "w-full max-w-xs rounded-xl py-3.5 text-lg font-semibold shadow-lg",
              me.ready ? "border border-cream/30 text-cream" : "bg-brass text-ink",
            )}
          >
            {me.ready ? "Not ready yet" : "I'm ready"}
          </button>
        ) : (
          <p className="text-sm text-cream/70">
            {trimmed ? "Pick an empty seat." : "Type your name, then pick a seat."}
          </p>
        )}
        {me && !trimmed && <p className="text-xs text-cream/50">Name changes apply next time you sit.</p>}
      </div>
    </div>
  );
}
