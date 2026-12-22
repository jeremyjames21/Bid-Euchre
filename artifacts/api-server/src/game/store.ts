import { randomInt } from "node:crypto";
import { eq, lt, sql } from "drizzle-orm";
import { db, roomsTable } from "@workspace/db";
import { newGame, type GameState } from "./engine";

export const ROOM_CHANNEL = "room_changed";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function createRoom(): Promise<string> {
  await db.delete(roomsTable).where(lt(roomsTable.updatedAt, new Date(Date.now() - ROOM_TTL_MS)));
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = Array.from({ length: 5 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    const inserted = await db.insert(roomsTable).values({ code, state: newGame() }).onConflictDoNothing().returning();
    if (inserted.length > 0) return code;
  }
  throw new Error("Could not allocate a room code");
}

export async function loadRoom(code: string): Promise<GameState | null> {
  const [row] = await db.select().from(roomsTable).where(eq(roomsTable.code, code));
  return row ? (row.state as GameState) : null;
}

/**
 * Applies a change under a row lock so concurrent actions cannot overwrite each other.
 * `change` returns false to leave the room untouched. Listeners are notified on commit.
 */
export async function updateRoom(
  code: string,
  change: (state: GameState) => boolean | void,
  { notify = true }: { notify?: boolean } = {},
): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(roomsTable).where(eq(roomsTable.code, code)).for("update");
    if (!row) return;
    const state = row.state as GameState;
    if (change(state) === false) return;
    await tx.update(roomsTable).set({ state, updatedAt: new Date() }).where(eq(roomsTable.code, code));
    if (notify) await tx.execute(sql`select pg_notify(${ROOM_CHANNEL}, ${code})`);
  });
}
