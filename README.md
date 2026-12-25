# shopfront-demo

## The Skuld AI showcase repository

This is the public showcase repository for [Skuld AI](https://skuldai.com): a small shop app built
with `@skuldai/flows`, used to show how Skuld reviews pull requests as a flows diff.

- **Live demo, no login needed:** <https://skuldai.com/demo>
- **The flows framework:** <https://github.com/SkuldAI/flows>

The open pull requests here are showcase PRs. Each one demonstrates a review situation:

- a focused change,
- a risky step reorder,
- a broad change.

## The app

A small e-commerce API demo, built on the flows boilerplate: customers sign up and log in, browse
products, fill a cart, check out, and the payment provider confirms the order through a signed
webhook. Money is integer cents throughout.

| Package | What it is |
|---|---|
| [`server/`](./server) | The shop API. Node + TypeScript, [`@skuldai/flows`](https://www.npmjs.com/package/@skuldai/flows) v4 action pipelines with ports, [`@skuldai/flows-hoa`](https://www.npmjs.com/package/@skuldai/flows-hoa), `@skuldai/http-trigger`, MongoDB/Mongoose, Jest |
| [`client/`](./client) | The shop UI (React + Vite): sign in, sign up, catalogue, product, cart with discount codes, checkout, orders and order. Components emit events, UI flows (`@skuldai/dom-trigger`) call the shop API through ports, read hooks load the screens. |
| [`scripts/`](./scripts) | Monorepo tooling: setup, dev, build, mobile sync, DB seed/migrate, contracts and events codegen, screen captures |
| [`.skuld/`](./.skuld) | What Skuld reads next to the code: `rules.json` and the print-screen of each screen (`screens/<slug>.png`) |
| [`docs/recipes/`](./docs/recipes) | Step-by-step recipes for the common changes |

**Where is login?** [`server/src/flows/auth/login.ts`](./server/src/flows/auth/login.ts): parse
the body, find the customer by email, verify the password, issue a session token, format the
response.

## The shop flows

Every endpoint is one flow file under `server/src/flows/`. The array it exports is the pipeline,
and the FLOW MAP block at the top of the file lists its steps.

| Flow id | Method + path | Purpose |
|---|---|---|
| `auth/signup` | `POST /api/auth/signup` | Create a customer from email + password and return a session token |
| `auth/login` | `POST /api/auth/login` | Check email + password and return a session token |
| `products/list_products` | `GET /api/products?q=&category=&page=&limit=` | Search and page the active catalogue |
| `products/get_product` | `GET /api/products/:id` | One product |
| `cart/get_cart` | `GET /api/cart` | The customer's cart with line totals and subtotal |
| `cart/add_item` | `POST /api/cart/items` | Add a product (or more of it), within stock |
| `cart/remove_item` | `DELETE /api/cart/items/:productId` | Remove a line from the cart |
| `checkout/checkout` | `POST /api/checkout` | Re-price the cart, reserve stock, compute subtotal + shipping + tax, create a pending order and a payment intent |
| `orders/list_orders` | `GET /api/orders?page=&limit=&archived=` | The customer's orders, newest first; archived ones only with `archived=true` |
| `orders/get_order` | `GET /api/orders/:id` | One of the customer's orders, archived or not (404 for anyone else's) |
| `orders/archive_order` | `POST /api/orders/:id/archive` | Take an order out of the customer's list (`archivedAt`); orders are never deleted |
| `orders/unarchive_order` | `POST /api/orders/:id/unarchive` | Bring an archived order back into the list |
| `payments/webhook` | `POST /api/payments/webhook` | Verify the provider's HMAC signature, mark the order paid or failed (an archived order too: a payment that succeeds brings it back into the list); idempotent on the event id |

Also in the server: `health/get_health` (`GET /api/health`).

### Authentication

The shop does not use Firebase. `signup` and `login` return an opaque session token; send it as
`Authorization: Bearer <token>` to the cart, checkout and orders endpoints. The token is random,
only its sha256 is stored (`sessions` collection, 30-day expiry), and the shared step
[`server/src/actions/auth/requireSession.ts`](./server/src/actions/auth/requireSession.ts) checks
it. Passwords are hashed with scrypt behind the `passwords` port. A wrong password and an unknown
email get the same 401 with the same message.

### Payments

Checkout creates a payment intent through the `payments` port (`server/src/infra/payments.ts`, a
local sandbox provider: no network, no account). The provider reports the result to
`POST /api/payments/webhook` with `X-Payment-Signature: sha256=<hex HMAC-SHA256 of the raw body>`,
keyed with `PAYMENTS_WEBHOOK_SECRET`. A bad signature answers 400. A replayed event id is
acknowledged and changes nothing. A failed payment puts the reserved stock back.

### Try it

```bash
npm run seed    # a few products ("Canvas tote bag", "Ceramic mug", ...)

curl -s -X POST localhost:3000/api/auth/signup -H 'Content-Type: application/json' \
  -d '{"email":"sam@example.com","password":"correct horse"}'
# {"result":{"token":"…","expiresAt":"…","customer":{…}},"success":true}

curl -s localhost:3000/api/products?q=mug
curl -s -X POST localhost:3000/api/cart/items -H 'Authorization: Bearer <token>' \
  -H 'Content-Type: application/json' -d '{"productId":"<id>","quantity":2}'
curl -s -X POST localhost:3000/api/checkout -H 'Authorization: Bearer <token>'
```

## The shop UI

`client/` is the shop on top of that API. Eight screens, one page file each under
`client/src/pages/`:

| Screen | Route | Who | What it shows | Print-screen |
|---|---|---|---|---|
| Sign In | `/login` | visitor | email + password form | `.skuld/screens/sign-in.png` |
| Sign Up | `/signup` | visitor | name, email and password form | `.skuld/screens/sign-up.png` |
| Catalogue | `/` | anyone | search and the product cards (reads `products/list_products`) | `.skuld/screens/catalogue.png` |
| Product | `/products/:id` | anyone | one product, quantity, "Add to cart" (reads `products/get_product`) | `.skuld/screens/product.png` |
| Cart | `/cart` | customer | the lines, the discount code, the cart total (reads `cart/get_cart`) | `.skuld/screens/cart.png` |
| Checkout | `/checkout` | customer | the order summary with the discount, "Place order" (reads `cart/get_cart`) | `.skuld/screens/checkout.png` |
| Orders | `/orders` | customer | the customer's orders, newest first, each with "Archive"; `?archived=true` lists the archived ones, each with "Restore" (reads `orders/list_orders`) | `.skuld/screens/orders.png` |
| Order | `/orders/:id` | customer | status, lines, totals and the discount of one order, "Archive" or "Restore" (reads `orders/get_order`) | `.skuld/screens/order.png` |

The customer screens sit behind `RequireAuth`: a visitor is sent to `/login`. A page reads through
a hook (`useProducts`, `useProduct`, `useCart`, `useOrders`, `useOrder`) and renders organisms;
every write is a UI flow under `client/src/flows/` (18 of them), started by a `flows:domain.verb`
event an organism raises. The client rules are in [client/ARCHITECTURE.md](./client/ARCHITECTURE.md).

### Discount codes

A discount code is checked by the server, never by the client, in three places:

- **Cart preview.** "Apply" on the cart raises `flows:cart.apply-discount`; the UI flow asks
  `GET /api/cart?discountCode=<code>`. The answer carries `discount: { code, amountCents }` and
  `discountedSubtotalCents`. Nothing is redeemed by a preview. The accepted code is kept in the
  `shopUi` store slice, so the checkout screen shows the same cart; "Remove" clears it.
- **Checkout.** "Place order" sends `POST /api/checkout` with `{ discountCode }`. The server loads
  the code again, re-prices the cart, counts the redemption and takes the discount off the total
  (shipping and tax are computed on the subtotal). A code can also be entered on the checkout screen (`flows:checkout.apply-discount`).
- **On the order.** The order keeps `discount: { code, amountCents }`; the order screen shows the
  discount line in the totals and "Discount code WELCOME10 took $5.80 off this order."

A code the server refuses answers 400 with a `code` the client turns into a message:
`discount_invalid`, `discount_not_yet_valid`, `discount_expired`, `discount_exhausted`,
`discount_min_subtotal`. `npm run seed` inserts three codes: `WELCOME10` (10 % off from $20),
`SAVE5` ($5 off from $30, 500 uses) and `SUMMER25` (over, for trying `discount_expired`).

### User stories and story tags

Skuld (the map and review tool for `@skuldai/flows` projects) draws the shop as six user stories:
`Screen → UI flow → Screen`, with the server flows each step calls. It reads them from four tags
in the header comments (Stories v2):

| Tag | Where | Meaning |
|---|---|---|
| `@story <Title> #<n>` | UI flow, page, read hook, server flow | the story it belongs to; `#<n>` is its place in it |
| `@actor <Name>` | same | who performs the story (`Visitor`, `Customer`, `Payment provider`) |
| `@screen <Name> (<route>)` | UI flow: the screen it starts on, and on a second line the screen it leads to; page: the screen it is | names a screen; the same name is the same screen everywhere |
| `@reads <server flow id>` | page or read hook | a server flow it reads, only when the code does not show the `GET` plainly |

| Story | Actor | Screens | UI flows (`client/src/flows/`) |
|---|---|---|---|
| Sign in | Customer | Sign In → Catalogue | `auth/sign_in`, `auth/sign_out` |
| Create an account | Visitor | Sign Up → Catalogue | `auth/sign_up` |
| Browse products | Visitor | Catalogue → Product → Catalogue | `catalogue/search`, `catalogue/open_product`, `catalogue/continue_shopping` |
| Buy a product | Customer | Catalogue → Product → Cart → Checkout → Order | `catalogue/buy_product`, `cart/add_item`, `cart/view_cart`, `checkout/go_to_checkout`, `checkout/apply_discount`, `checkout/place_order`; the server flow `payments/webhook` names this story too |
| Manage the cart | Customer | Cart | `cart/remove_item`, `cart/apply_discount`, `cart/remove_discount` |
| Track an order | Customer | Orders → Order | `orders/open_order`, `orders/archive_order`, `orders/unarchive_order` |

The server flows a UI flow calls are never written in a tag: Skuld reads them from the code of the
actions (`unsafe.server.call('<flow id>')`), and the reads of a page from its hook. Keep the tags
when you move or rename a page, a hook or a UI flow.

### Screen captures

A screen shows its print-screen in Skuld when the repository has `.skuld/screens/<slug>.png`. The
slug is the `@screen` name in lowercase with dashes (`Sign In` → `sign-in.png`); the file is a PNG
of the visible page at 1440x900, 1x.

```bash
npm run build                        # the capture uses the built client
npm run screens:capture              # writes the 8 PNGs
npm run screens:capture -- --check   # no capture: exit 1 when a screen has no PNG or a PNG has no screen
```

`scripts/screens-capture.mjs` finds the screens from the `@screen` tags (`client/src/pages` and
`client/src/flows`), starts the seeded shop (`scripts/screens/shop-harness.ts`) and drives headless
Chrome over the DevTools protocol: no extra dependency, no database, nothing leaves the machine.
The seeded shop is the real server flows and the real client build on a loopback port, with the
in-memory shop models of the server tests in place of MongoDB. Its data is fixed: the catalogue
and the discount codes of `npm run seed` (`scripts/db/shopData.ts`), the customer
`demo@example.com`, three paid orders (two with a discount code) and three lines in the cart with
`WELCOME10` applied. The same data gives the same PNGs, so a file changes only when its screen
does. A new `@screen` needs a state in `STATES` of the script: the capture fails without one. Run
it and commit the PNGs with the change that alters a screen. `CHROME_BIN` picks the browser.

## Quick start

```bash
npm run setup            # installs both packages, creates .env files from the examples
# fill in server/.env (MONGODB_URI, PAYMENTS_WEBHOOK_SECRET); client/.env only to point the client at another API host
npm run dev              # server on :3000, client on :8080
```

Check it is alive:

```bash
curl localhost:3000/api/health
# {"result":{"status":"ok","db":"connected",...},"success":true}
```

## Commands

| Command | What it does |
|---|---|
| `npm run setup` | install both packages, seed `.env` files |
| `npm run dev` | run server and client together, prefixed output |
| `npm run dev:server` / `dev:client` | run just one |
| `npm run build` | build the client (`client/dist`), compile the server (`server/dist`), copy the client to `server/dist/spa`; changes no tracked file |
| `npm start` | run the production build — SPA and API on one origin, port 3000 |
| `npm run lint` | eslint the client, including the layer boundaries (0 errors, 0 warnings) |
| `npm test` | server tests (Jest, incl. the architecture self-scan) then client tests (Vitest, incl. the UI ratchet, every story and the contrast test); offline, no database |
| `npm run typecheck` | `tsc --noEmit` on the server and the client |
| `npm run contracts` / `contracts:check` | generate `client/src/infra/contracts.gen.ts` from the server flows / fail when it is stale |
| `npm run events` / `events:check` | generate `client/src/events/events.gen.ts` from the client flows / fail when it is stale |
| `npm run tokens` / `tokens:check` | generate the CSS variables and the Tailwind config from `client/src/tokens/tokens.json` / fail when they are stale |
| `npm run size` | build the client in memory and check the gzip budget of the UI-flows runtime chunk |
| `npm --prefix client run storybook` / `build-storybook` | Storybook on :6006 / static build into `client/storybook-static` (not committed) |
| `npm run screens:capture` (`-- --check`) | write the print-screen of every `@screen` to `.skuld/screens/<slug>.png` from the seeded shop (needs `npm run build`) / only check that every screen has its PNG |
| `npm run seed` | insert the shop products, the discount codes and a demo account |
| `npm run migrate` | run pending migrations (recorded in the `migrations` collection) |
| `npm run mobile -- android\|ios [--prod]` | build the web bundle and `cap sync` |

## Layout

```
shopfront-api/
├── package.json          thin orchestrator — delegates with `npm --prefix`
├── AGENTS.md             index of the agent rules (server + client) and the commands to run
├── scripts/              setup, dev, build, db/seed.ts, db/shopData.ts, db/migrate.ts, codegen/, screens-capture.mjs, screens/
├── .skuld/               rules.json and screens/<slug>.png, the print-screens of the 8 screens
├── server/
│   ├── index.ts          boot: bootPorts → new Flows({ ports }) → hooks → registerFolder → listen
│   ├── src/flows/        one file per endpoint: auth/, products/, cart/, checkout/, orders/, payments/ (+ health/)
│   ├── src/actions/      sealed steps shared by flows: auth/requireSession, auth/issueSession, cart/loadCart, checkout/priceCart, products/loadProduct, …
│   ├── src/lib/          PURE functions and constants (money, paging, projections, signature parsing)
│   ├── src/infra/        side effects, built once into frozen ports (mongo, models, passwords, hashing, payments, config, clock, …)
│   ├── src/types/        type-only
│   └── tests/            jest: actions, lib, infra, flows with fake ports and in-memory shop models, real HTTP on loopback, architecture self-scan
└── client/               the shop UI: 8 pages, 5 read hooks, 18 UI flows (src/flows) and their actions (src/actions)
```

The server rules (sealed actions, ports, FLOW MAP headers, zod `input` / `output`) are in
[server/ARCHITECTURE.md](./server/ARCHITECTURE.md), with a quick reference in
[server/AGENTS.md](./server/AGENTS.md).

## Environment

Copy `server/.env.example` → `server/.env` and `client/.env.example` → `client/.env`
(`npm run setup` does this). Both files list every variable with a comment.

| Where | Needed for |
|---|---|
| `server`: `MONGODB_URI` | booting against any MongoDB other than the default `mongodb://localhost:27017/flows-boilerplate` |
| `server`: `PAYMENTS_WEBHOOK_SECRET` | accepting payment webhooks (unset: every delivery is refused) |
| `server`: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | nothing in the shop: no flow uses the `firebase` port (the health check reports whether it is configured) |
| `client`: `VITE_API_BASE_URL` | the client's API base URL (blank: the per-environment default) |

No secret is committed anywhere in this repo.

## Tests

```bash
env -u MONGODB_URI -u MONGODB_DB npm test                  # everything: server Jest, then client Vitest
cd server && env -u MONGODB_URI -u MONGODB_DB npx jest tests/flows/checkout.test.ts   # one file
```

Nothing needs a database, the network or a payment account. Shop actions and flows run against
fake ports and small in-memory stand-ins for the shop collections (`server/tests/support/shopFakes.ts`),
`tests/boot/shop_http.test.ts` drives the shop over real HTTP on a loopback port, and
`tests/architecture.test.ts` scans `server/src` for rule violations.
