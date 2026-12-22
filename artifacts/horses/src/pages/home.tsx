import { useState } from "react";
import { useLocation } from "wouter";
import { useCreateRoom } from "@workspace/api-client-react";
import { ArrowRight, Plus } from "lucide-react";
import type { Card } from "@workspace/game";
import { PlayingCard } from "@/components/playing-card";

const FAN: Card[] = [
  { id: "a", suit: "C", rank: "J" },
  { id: "b", suit: "S", rank: "J" },
  { id: "c", suit: "S", rank: "A" },
  { id: "d", suit: "H", rank: "K" },
  { id: "e", suit: "D", rank: "10" },
];

export default function Home() {
  const [, navigate] = useLocation();
  const create = useCreateRoom();
  const [code, setCode] = useState("");
  const clean = code.replace(/[^a-zA-Z]/g, "").toUpperCase();

  return (
    <div className="felt min-h-[100dvh] text-cream">
      <div className="relative mx-auto flex min-h-[100dvh] max-w-5xl flex-col px-5 py-8 md:flex-row md:items-center md:gap-16">
        <div className="flex-1">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-brass">Double-deck bid euchre</p>
          <h1 className="font-display mt-3 text-6xl font-black leading-[0.9] md:text-8xl">Horses</h1>
          <p className="mt-5 max-w-md text-lg text-cream/80">
            The kitchen table, moved online. Four seats, two decks, one kitty, and an argument about whether you
            really had eight.
          </p>

          <div className="mt-10 flex max-w-md flex-col gap-4">
            <button
              data-testid="button-create-room"
              disabled={create.isPending}
              onClick={() => create.mutate(undefined, { onSuccess: (room) => navigate(`/room/${room.code}`) })}
              className="flex items-center justify-between rounded-xl bg-brass px-5 py-4 text-left font-semibold text-ink shadow-lg transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            >
              <span>
                <span className="block text-lg">{create.isPending ? "Setting the table..." : "Deal a new game"}</span>
                <span className="block text-sm font-normal text-ink/70">Get a link to send the family</span>
              </span>
              <Plus className="h-6 w-6" />
            </button>
            {create.isError && (
              <p className="text-sm text-[#f3b2a8]" data-testid="text-create-error">
                Couldn't open a table. Try again in a moment.
              </p>
            )}

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (clean.length >= 4) navigate(`/room/${clean}`);
              }}
            >
              <input
                data-testid="input-room-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Room code"
                maxLength={8}
                className="min-w-0 flex-1 rounded-xl border border-cream/25 bg-felt-deep/60 px-4 py-3 font-mono text-lg uppercase tracking-[0.25em] text-cream placeholder:normal-case placeholder:tracking-normal placeholder:text-cream/40 focus:border-brass focus:outline-none"
              />
              <button
                data-testid="button-join-room"
                disabled={clean.length < 4}
                className="flex items-center gap-1 rounded-xl border border-cream/30 px-4 font-semibold disabled:opacity-40"
              >
                Join <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="relative mt-14 flex h-56 flex-1 items-end justify-center md:mt-0 md:h-80">
          {FAN.map((c, i) => (
            <div
              key={c.id}
              className="absolute bottom-4 origin-bottom"
              style={{ transform: `translateX(${(i - 2) * 38}px) rotate(${(i - 2) * 11}deg)` }}
            >
              <PlayingCard card={c} trump="S" size="lg" />
            </div>
          ))}
          <p className="absolute -bottom-4 font-mono text-[11px] uppercase tracking-widest text-cream/50">
            Spades are trump. Both jacks are yours.
          </p>
        </div>
      </div>
    </div>
  );
}
