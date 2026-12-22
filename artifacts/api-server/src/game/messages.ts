import { z } from "zod/v4";

const seat = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

export const clientMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("join"), code: z.string().max(12), token: z.string().min(32).max(100) }),
  z.object({ type: z.literal("ping") }),
  z.object({ type: z.literal("sit"), seat, name: z.string().trim().min(1).max(20) }),
  z.object({ type: z.literal("leaveSeat") }),
  z.object({ type: z.literal("ready"), ready: z.boolean() }),
  z.object({ type: z.literal("addBot"), seat }),
  z.object({ type: z.literal("removeBot"), seat }),
  z.object({ type: z.literal("bid"), tricks: z.number().int(), trump: z.enum(["S", "H", "C", "D", "NTH", "NTL"]) }),
  z.object({ type: z.literal("pass") }),
  z.object({ type: z.literal("discard"), cardIds: z.array(z.string().max(12)).max(15) }),
  z.object({ type: z.literal("play"), cardId: z.string().max(12) }),
  z.object({ type: z.literal("nextHand") }),
  z.object({ type: z.literal("rematch") }),
]);

export type Action = Exclude<z.infer<typeof clientMessage>, { type: "join" | "ping" }>;
