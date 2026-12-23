import type { Card, Trump } from "@workspace/game";
import { SUIT_SYMBOL, effectiveSuit, isTrumpSuit } from "@workspace/game";
import { cn } from "@/lib/utils";

/** Text presentation selector so suit glyphs never render as emoji. */
export const suitGlyph = (s: Card["suit"]) => SUIT_SYMBOL[s] + "\uFE0E";
export const isRed = (s: Card["suit"]) => s === "H" || s === "D";

export function bowerOf(card: Card, trump: Trump | null): "R" | "L" | null {
  if (!trump || !isTrumpSuit(trump) || card.rank !== "J") return null;
  if (card.suit === trump) return "R";
  if (effectiveSuit(card, trump) === trump) return "L";
  return null;
}

interface Props {
  card: Card;
  trump?: Trump | null;
  size?: "sm" | "md" | "lg" | "table";
  dim?: boolean;
  highlight?: boolean;
  tag?: string;
  className?: string;
}

const SIZES = {
  sm: "w-11 h-16 text-[11px]",
  md: "w-16 h-[5.75rem] text-base sm:w-[5.5rem] sm:h-[7.75rem] sm:text-xl",
  // Cards played to the table: larger, with 1.5x corner value and suit.
  table: "w-[4.5rem] h-[6.5rem] text-2xl sm:w-[6.25rem] sm:h-[8.75rem] sm:text-3xl",
  lg: "w-16 h-24 text-sm sm:w-20 sm:h-28 sm:text-base",
};

export function PlayingCard({ card, trump = null, size = "md", dim, highlight, tag, className }: Props) {
  const red = isRed(card.suit);
  const trumpCard = !!trump && isTrumpSuit(trump) && effectiveSuit(card, trump) === trump;
  const bower = bowerOf(card, trump);
  return (
    <div
      className={cn(
        "card-face relative select-none rounded-lg border shadow-[0_2px_6px_rgba(10,25,18,.35)] transition-[opacity,filter]",
        SIZES[size],
        trumpCard ? "border-brass/90 ring-1 ring-brass/60" : "border-ink/15",
        highlight && "ring-2 ring-brass shadow-[0_6px_18px_rgba(10,25,18,.5)]",
        dim && "opacity-45 saturate-50",
        red ? "text-crimson" : "text-ink",
        className,
      )}
      data-testid={`card-${card.id}`}
    >
      <div className="absolute left-1 top-0.5 flex flex-col items-center leading-none">
        <span className="font-display font-bold">{card.rank}</span>
        <span className="text-[1.15em]">{suitGlyph(card.suit)}</span>
      </div>
      <div
        className={cn(
          "absolute inset-0 flex items-center leading-none",
          // Table cards move the big symbol aside to make room for the larger corner.
          size === "table" ? "justify-end pr-1.5 text-[1.5em]" : "justify-center pt-2 text-[2.2em]",
        )}
      >
        {suitGlyph(card.suit)}
      </div>
      {bower && (
        <span className="absolute bottom-0.5 right-0.5 rounded bg-ink px-1 text-[min(0.7em,0.875rem)] font-bold uppercase tracking-wide text-brass">
          {bower === "R" ? "Right" : "Left"}
        </span>
      )}
      {!bower && trumpCard && (
        <span className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full bg-brass" aria-label="trump" />
      )}
      {tag && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-brass px-1.5 text-[0.65em] font-bold uppercase text-ink">
          {tag}
        </span>
      )}
    </div>
  );
}

export function CardBack({ className }: { className?: string }) {
  return <div className={cn("card-back rounded-md border-2 border-cream/90 shadow", className)} />;
}

export function TrumpMark({ trump, className }: { trump: Trump; className?: string }) {
  if (trump === "NTH") return <span className={cn("font-display font-bold", className)}>NT&uarr;</span>;
  if (trump === "NTL") return <span className={cn("font-display font-bold", className)}>NT&darr;</span>;
  return <span className={cn(isRed(trump) ? "text-crimson" : "text-ink", className)}>{suitGlyph(trump)}</span>;
}
