# CLAUDE.md — server

The rules for agents working in this package are in **[AGENTS.md](./AGENTS.md)** (quick reference
and decision checklist) and **[ARCHITECTURE.md](./ARCHITECTURE.md)** (the single source of truth,
mirrored to `.cursorrules`). **Read both before writing any flow or action.**

Quick facts:

- `src/` has six folders: `flows/`, `actions/` (sealed, `@lib/*` imports only), `lib/` (pure),
  `infra/` (side effects, built into frozen **ports**), `triggers/` (holds no file today), `types/`.
- I/O reaches actions only through `unsafe` ports: `models`, `firebase`, `log`, `clock`, `ids`,
  `config`, `db`, `passwords`, `hashing`, `payments`, `idempotency`. Mutable per-request values go on `unsafe.state`, declared
  in the flow's FLOW MAP.
- A flow may export zod `input` / `output` schemas next to `triggers` and `default`. They are the
  client contract: after changing a schema or a trigger run `npm run contracts` and commit
  `client/src/infra/contracts.gen.ts`.
- Repeatable writes use `withIdempotency` (no flow uses it yet; pattern in ARCHITECTURE.md 9.1).
- `new Flows({ ports })` and `new HttpTrigger(flows, {}, …)`: the unsafe given to HttpTrigger must
  be `{}`.
- Commands: `npm run dev`, `npm test`, `npm run typecheck`, `npm run build`, `npm run contracts`,
  `npm run contracts:check`. `npm test`, `npm run typecheck` and `npm run build` must pass before
  you finish.
- Actions never call actions: a step that needs another action's result reads it from `data`, and
  that action is its own step earlier in the flow array.
- Reference flows: [`src/flows/cart/add_item.ts`](src/flows/cart/add_item.ts) (`input` /
  `output`, body parsing, shared actions), [`src/flows/orders/get_order.ts`](src/flows/orders/get_order.ts)
  (`input` from the route `id`, 404 for another customer's order),
  [`src/flows/checkout/checkout.ts`](src/flows/checkout/checkout.ts) (a long pipeline). Recipes: [`docs/recipes.md`](docs/recipes.md).
