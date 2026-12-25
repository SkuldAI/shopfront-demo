# server

An action-oriented API server built on [`@skuldai/flows`](https://www.npmjs.com/package/@skuldai/flows) v4
(ports), [`@skuldai/flows-hoa`](https://www.npmjs.com/package/@skuldai/flows-hoa) and
[`@skuldai/http-trigger`](https://www.npmjs.com/package/@skuldai/http-trigger), with MongoDB via
Mongoose. It is the shop API: customers, sessions, products, carts, checkout, orders and payment
webhooks. Flows declare their request and response as zod
schemas, from which the client's typed contract is generated.

- **Architecture rules**: [ARCHITECTURE.md](./ARCHITECTURE.md) (mirrored to `.cursorrules`)
- **Agent quick reference**: [AGENTS.md](./AGENTS.md) (`CLAUDE.md` points to it)
- **Recipes**: [docs/recipes.md](./docs/recipes.md) (server), [../docs/recipes/](../docs/recipes/)
  (server and client together)

## Quick start

```bash
npm install
cp .env.example .env    # then fill in MONGODB_URI, PAYMENTS_WEBHOOK_SECRET
npm run dev             # http://localhost:3000
curl localhost:3000/api/health
```

`/api/health` verifies the database wiring. No endpoint needs Firebase.

## Layout

```
index.ts              boot: bootPorts → new Flows({ ports }) → hooks → registerFolder → listen
src/
  flows/              one file per process; the array IS the pipeline
    auth/ products/ cart/ checkout/ orders/ payments/     the shop
    health/
    cart/add_item.ts          input/output schemas, body parsing, shared actions (the reference)
  actions/            sealed steps, one per file (import only @lib/*; I/O through `unsafe` ports)
    auth/requireSession.ts    shop session token → data.customer
    auth/issueSession.ts      new session token for a customer
    cart/loadCart.ts          the customer's cart → data.cart
    checkout/priceCart.ts     data.cart at today's prices → data.lines
    products/loadProduct.ts   data.productId → data.product
    discounts/loadDiscount.ts data.discountCode → data.discountRule
  lib/                PURE: httpError, roles, accountResponse, shopResponse, money, discount,
                      paging, objectId, customerAuth, paymentSignature, staticRoot,
                      validate (parseInput / shapeOutput), idempotency
  infra/              side effects, built once into frozen ports
    unsafe.ts           the typed ports contract (types only)
    ports.ts boot.ts    buildPorts() / bootPorts()
    mongo.ts firebase.ts logger.ts config.ts clock.ts models/
    passwords.ts hashing.ts payments.ts
    idempotency.ts      Mongo store for withIdempotency (TTL index)
  types/              shared interfaces (type-only)
tests/                jest: actions, lib, infra (ports, the Account model), flows with fake ports
                      and in-memory shop models, real HTTP on loopback, architecture self-scan,
                      contracts check
docs/recipes.md       how to add an endpoint, schemas, action, port, model, HOA, trigger
static/               placeholder index.html, served while there is no client build (the root
                      `npm run build` copies the client to dist/spa; nothing writes here)
```

`src/triggers/` is the sixth allowed folder (entry points that decide when a flow runs). It holds
no file today, so it is not in the tree: HTTP is the only trigger and `index.ts` wires it.

## Endpoints

| Method | Path | Auth | Details |
|---|---|---|---|
| `GET` | `/api/health` | — | uptime, mongo state, firebase state |
| `POST` | `/api/auth/signup` | — | `{ email, password, name? }` → 201 with a session token |
| `POST` | `/api/auth/login` | — | `{ email, password }` → a session token |
| `GET` | `/api/products` | — | `?q&category&page&limit` |
| `GET` | `/api/products/:id` | — | 404 when not sold |
| `GET` | `/api/cart` | session | `?discountCode` previews a code |
| `POST` | `/api/cart/items` | session | `{ productId, quantity? }` |
| `DELETE` | `/api/cart/items/:productId` | session | 404 when not in the cart |
| `POST` | `/api/checkout` | session | `{ discountCode? }` → 201 with the order and the payment intent |
| `GET` | `/api/orders` | session | `?page&limit`, newest first |
| `GET` | `/api/orders/:id` | session | 404 when not yours |
| `POST` | `/api/payments/webhook` | signature | `X-Payment-Signature`, HMAC-SHA256 of the raw body |

Shop requests send `Authorization: Bearer <session token>` (from signup or login, checked by
`requireSession`). The header is the only place a token is
read from: a token in the URL (`?token=`) is ignored and the request answers 401.

## Contracts

The `triggers`, `input` and `output` exports of the flows are the API contract.
`npm run contracts` writes them to `../client/src/infra/contracts.gen.ts`; `npm run contracts:check`
(and `npm test`) fail when that file is stale. Run it and commit the result whenever a schema or a
route changes.

## Environment

See [.env.example](./.env.example). The server boots once it can reach MongoDB at `MONGODB_URI`
(read in `src/infra/mongo.ts`; default `mongodb://localhost:27017/flows-boilerplate`).
`FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` (or
`GOOGLE_APPLICATION_CREDENTIALS`), read in `src/infra/firebase.ts`, feed the `firebase` port, which
no flow uses today. `PAYMENTS_WEBHOOK_SECRET` is needed to accept payment webhooks (unset:
every delivery is refused).

`src/infra/config.ts` reads `PORT` (default 3000), `CORS_ORIGINS` (comma-separated; default: the
four local origins listed in `.env.example`) and `PAYMENTS_WEBHOOK_SECRET`. `src/infra/logger.ts` reads `LOG_LEVEL`
(default `debug`, `info` in production) and `NODE_ENV` (`production` switches to JSON log lines).

## Tests

`npm test` runs offline (no Mongo, no network, no Firebase). It includes the architecture self-scan
and the contracts check.

## Adding an endpoint

1. Create `src/flows/<domain>/<verb>_<noun>.ts` with a Flow Map doc block.
2. `export const triggers = [{ type: 'http', method: 'POST', path: '<domain-plural>' }]` — the
   `/api/` prefix is added for you.
3. `export default [...]` listing the actions in order. Add `handleJson` if you read the body,
   and `requireSession` if you need the signed-in customer.
4. Write each local action as a named function doing one thing, taking only the ports it needs
   (`unsafe: Pick<Unsafe, 'models'>`).
5. End with a formatter returning `{ response: { result, success: true } }`.
6. To type the endpoint for the client, export `input` / `output` zod schemas and run
   `npm run contracts` (see [docs/recipes.md](./docs/recipes.md)).

No route table to update — `registerFolder` discovers the file at boot.
