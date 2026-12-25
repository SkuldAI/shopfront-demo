# AGENTS.md — server

**Audience: every AI agent that edits `server/` — Claude Code, Cursor, Kiro, or any other
assistant. These rules are MANDATORY.** The single source of truth is
[ARCHITECTURE.md](./ARCHITECTURE.md) (mirrored byte-for-byte to `.cursorrules`). This file is the
quick reference. `CLAUDE.md` points here. Client rules are in [`../client/AGENTS.md`](../client/AGENTS.md).

Stack: `@skuldai/flows` `4.0.0` (ports), `@skuldai/flows-hoa` `0.2.0`,
`@skuldai/http-trigger` `2.1.0`, zod, Mongoose, Firebase Admin, winston, Jest. The three
`@skuldai` versions are exact pins in `package.json`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | ts-node with `.env` loaded, port 3000 |
| `npm test` | offline unit tests + the architecture self-scan (no Mongo, no network) |
| `npm run typecheck` | `tsc --noEmit` on `src/` and `index.ts` |
| `npm run build` | compile to `dist/`, resolve path aliases, copy the placeholder `static/` to `dist/static` (the root `npm run build` adds the client as `dist/spa`) |
| `npm start` | run the compiled build |
| `npm run contracts` | regenerate `client/src/infra/contracts.gen.ts` from the flows' `triggers`, `input`, `output` |
| `npm run contracts:check` | exit 1 when that file is stale (no write) |

Before you say you are done: `npm test`, `npm run typecheck` and `npm run build` must all pass.
If you changed a flow's `triggers`, `input` or `output`: run `npm run contracts` and commit
`client/src/infra/contracts.gen.ts` (`npm run contracts:check` must pass; `npm test` checks it too).

## Where does my code go? (decision checklist)

1. A step in a pipeline (validate, load, decide, persist, respond)? → **action** in
   `src/actions/<domain>/<verb>.ts`, used by at least one flow.
2. A step used by exactly one flow? → a named function **inside that flow file**.
3. A pure function or constant (projection, calculation, validation helper)? → **`src/lib/`**.
4. Touches Mongo, Firebase, the network, the file system, env vars, the clock or randomness? →
   **`src/infra/`**, exposed to actions as a **port**.
5. Decides *when* a flow runs (interval, queue, CLI)? → **`src/triggers/`** (holds no file today).
6. Shared TypeScript interfaces? → **`src/types/`** (types only).
7. Retry, timeout, fallback, guard, idempotency around a step? → a **HOA** in the flow array.
8. The shape of a request or a response? → `export const input` / `export const output` (zod) in
   the **flow file**.

## Non-negotiables

1. **Actions are sealed.** An action value-imports only `@lib/*`. No npm packages, no `node:*`, no
   `@infra/*`, no other action. `import type` from anywhere is fine.
2. **I/O only through ports.** Use `unsafe.models`, `unsafe.firebase`, `unsafe.log`, `unsafe.clock`,
   `unsafe.ids`, `unsafe.config`, `unsafe.db`, `unsafe.passwords`, `unsafe.hashing`,
   `unsafe.payments` (`unsafe.idempotency` is read by
   `withIdempotency`, not by your code). Never `process.env`, `Date.now()`, `new Date()` (no
   argument), `Math.random()`, `setTimeout` or `setInterval` in `actions/`, `lib/` or flows: time and
   waiting come from `unsafe.clock` (`now`, `date`, `sleep`). Declare the smallest
   `Pick<Unsafe, ...>` for the second parameter.
3. **Never write to a port**, or below it. Ports are frozen.
4. **`lib/` is pure.** No I/O, no clock, no randomness, no env, no module-level mutable state, no
   imports of actions, flows or infra.
5. **Mutation only through `unsafe.state`** (discouraged) and only for Mongoose documents. Declare
   each key in the flow's FLOW MAP `STATE (unsafe.state):` block; one writer per key.
6. **Prefer `data`.** Return `{ ...data, thing }`. `data` is JSON-cloned between actions: no
   Mongoose documents, no `req`/`res`, no `Date` you care about.
7. **Compose in the flow array.** Actions never call actions. Reuse = the same action in several
   flows.
8. **HOAs in the flow array only.** `withRetry` needs `idempotent` and `retryOn`; never retry a
   step that writes `unsafe.state`.
9. **`HttpError` comes from `@lib/httpError`.** There is no other error utility.
10. **`new HttpTrigger(flows, {}, …)`: the unsafe passed to HttpTrigger MUST be `{}`.** Ports live
    only on `new Flows({ ports })`; Flows v4 rejects a request scope that contains a port key.
11. **Named function declarations only**, one responsibility per action, short (~40 lines max).
12. **Routes are auto-prefixed with `/api/`.** Declare `path: 'cart/items'`. Add `handleJson` before
    reading `data.body`. Add `requireSession` (a shop session token) for authenticated flows. The token is
    read from the `Authorization: Bearer` header only: never accept one from the URL (`?token=`).
13. **Ownership checks answer 404, not 403** (see `loadOwnedOrder` in `orders/get_order`).
14. **Keep the FLOW MAP header true**: `ACTIONS:` equals the array, in order.
15. **Do not add folders to `src/`** beyond `flows`, `actions`, `lib`, `infra`, `triggers`, `types`.
16. **Secrets come from the environment only** (see `.env.example`), never from source. Never print
    them.
17. **Never import a model class.** Reach models through `unsafe.models`.
18. **A flow file exports `triggers`, `input`, `output` and `default`, nothing else.** `input` and
    `output` are zod schemas. `input` is ONE object: the route parameters plus the body (a route
    parameter: `orders/get_order`; a body: `cart/add_item`). Validate with `parseInput(input, …)` and shape the result with
    `shapeOutput(output, …)` (both from `@lib/validate`). Flows may import `zod`; `lib/` and actions
    may not.
19. **Regenerate the contracts.** When a schema or a trigger changes, run `npm run contracts` and
    commit `client/src/infra/contracts.gen.ts`. `npm run contracts:check` must pass. Never edit the
    generated file by hand.
20. **A write a client may repeat is wrapped with `withIdempotency`** (no flow uses it yet; the
    pattern is in ARCHITECTURE.md 9.1 and `docs/recipes.md`): a key namespaced per caller
    (`accountIdempotencyKey` for the account flows), an explicit `scope`, and the wrapped
    action returns only what may be stored (no headers). Answer idempotency errors with
    `idempotencyHttpError` (the error's own `status`, `description` and `code`); never send the
    error's `message`, it holds the key. With a retry: `withRetry(withIdempotency(x), { idempotent: 'via-key' })`.

## Flow skeleton

```typescript
/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  CART/ADD_ITEM.TS                                            — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  POST /api/cart/items          (Authorization: Bearer <session token>)   ║
 * ║                                body: { productId, quantity? }            ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession         bearer session token → data.customer         ║
 * ║    • handleJson             parse the request body onto data.body        ║
 * ║    • validateAddItem        body → data.input, data.productId            ║
 * ║    • loadProduct            the product being added (404 when not sold)  ║
 * ║    • loadCart               the cart as it is now → data.cart            ║
 * ║    • addToCart              add to the line, within stock and the limit  ║
 * ║    • loadCart               the updated cart → data.cart                 ║
 * ║    • formatCart             shaped by the `output` schema                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { handleJson } from '@skuldai/http-trigger/dist';
import { requireSession } from '@actions/auth/requireSession';
import { loadCart } from '@actions/cart/loadCart';
import { loadProduct } from '@actions/products/loadProduct';
import { HttpError } from '@lib/httpError';
import { OBJECT_ID_PATTERN } from '@lib/objectId';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';

const MAX_LINE_QUANTITY = 20;

export const triggers = [{ type: 'http', method: 'POST', path: 'cart/items' }];
export const input = z.object({
    productId: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid product id'),
    quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY).default(1),
});
export const output = z.object({ items: z.array(z.object({ /* … */ })), itemCount: z.number().int() /* … */ });
export default [
    requireSession,
    handleJson,
    validateAddItem,
    loadProduct,
    loadCart,      // the cart before the write: addToCart reads data.cart, it never calls loadCart
    addToCart,
    loadCart,      // the same action again: the cart after the write
    formatCart,
];

function validateAddItem(data: { body?: unknown }) {
    const item = parseInput(input, data.body);                  // throws HttpError(400)
    return { ...data, input: item, productId: item.productId };
}
async function addToCart(data: { /* customer, product, input, cart */ }, unsafe: Pick<Unsafe, 'models'>) {
    // 400 over the per-line limit, 409 over the stock, else unsafe.models.Cart.updateOne(…)
    return data;
}
function formatCart(data: { cart: unknown }) {
    return { response: { result: shapeOutput(output, data.cart), success: true } };
}
```

**Reference implementation**: [`src/flows/cart/add_item.ts`](src/flows/cart/add_item.ts) (the
skeleton above is that file, shortened). Copy its shape rather than inventing a new one. A flow
with a `STATE` block: [`src/flows/auth/login.ts`](src/flows/auth/login.ts).
More recipes: [`docs/recipes.md`](docs/recipes.md).

## Response conventions

```typescript
{ response: { result: <payload>, success: true } }              // 200
{ status: 201, response: { result: <payload>, success: true } } // created
throw new HttpError(400, 'quantity: …')                          // client error (parseInput does this)
throw new HttpError(404, 'order not found')                      // also "not yours"
```

A thrown `HttpError` is answered with its status and its description as a JSON string. An
idempotency error is answered as `{ result: <description>, code, success: false }` with status
409 or 422 (`idempotencyHttpError`).

## How the rules are enforced

`npm test` runs `tests/architecture.test.ts`, which scans every file under `src/` (ARCH-001…008)
and fails with `file:line` messages, and `tests/contracts.test.ts`, which fails when
`client/src/infra/contracts.gen.ts` is stale. Fix the code, not the test. If a rule must change, change it in
`ARCHITECTURE.md` (and `.cursorrules`) and in `tests/support/archCheck.ts` together, on purpose.

## Secrets

Credentials come from the environment only; see [`.env.example`](.env.example). Never inline a
service-account key, API token or connection string in source, tests or logs.
