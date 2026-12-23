# Horses

Real-time four-player Double-Deck Bid Euchre with shareable game rooms and bots.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` then `pnpm start` — build and run web app plus API as one server (for hosts outside Replit, e.g. Render)
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- lib/game: card rules and the client/server message types (shared)
- artifacts/api-server/src/game: server-authoritative engine, bots, storage, WebSocket (/api/ws)
- artifacts/horses: web app

## Architecture decisions

- Room state is one Postgres row per room, changed under a row lock and fanned out with LISTEN/NOTIFY, so restarts and multiple instances are safe.
- Clients only ever receive their own hand.

## Product

- Rule interpretations: No Trump High and No Trump Low are separate calls (9 is high in Low); only the trick count makes a bid higher; a defending team taking all 11 tricks scores 22.

## User preferences



## Gotchas



## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
