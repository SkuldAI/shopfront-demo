# AGENTS.md

Rules for AI agents (and humans) working in this monorepo. Read the file for the package you touch
before writing code; the rules are MANDATORY.

| Package | Rules |
|---|---|
| `server/` | [server/AGENTS.md](./server/AGENTS.md) (quick reference) and [server/ARCHITECTURE.md](./server/ARCHITECTURE.md) (source of truth, mirrored to `server/.cursorrules`) |
| `client/` | [client/AGENTS.md](./client/AGENTS.md) (quick reference) and [client/ARCHITECTURE.md](./client/ARCHITECTURE.md) (source of truth) |
| a change that crosses both | [docs/recipes/](./docs/recipes/) (step-by-step) |
| migrating an older project | [MIGRATING.md](./MIGRATING.md) |

Server in one paragraph: `src/` holds `flows/`, `actions/`, `lib/`, `infra/`, `triggers/`, `types/`
and nothing else (`triggers/` has no file at the moment). Actions are sealed: they value-import only `@lib/*`. Side effects reach them as
frozen ports on `unsafe` (`new Flows({ ports })`). `lib/` is pure. Mutation only through declared
`unsafe.state`. Retry, timeout, fallback, guard, idempotency are HOAs from `@skuldai/flows-hoa` in
the flow array. A flow may export zod `input` / `output`: they validate, shape the response and are
the client contract. A write a client may retry is wrapped with `withIdempotency`.
`new HttpTrigger(flows, {}, …)`: the unsafe given to HttpTrigger must be `{}`.

Client in one paragraph: components sit in atomic layers (`atoms ← molecules ← organisms ←
templates ← pages`) and imports point down only. Components emit, flows act: an organism raises a
`flows:domain.verb` DOM event with `useEmit`; a UI flow in `src/flows/` runs actions whose I/O is a
port on `unsafe` (`store`, `cache`, `server`, `dom`, …). No `fetch`, `infra/*` or API client in a
component; no `document`, `window`, storage, `fetch` or React in `actions/`, `lib/`, `flows/`.
Every atom, molecule and organism has a story. Colours are design tokens (`src/tokens/tokens.json`):
no hex, no inline `style`. The reference flows on the server are `server/src/flows/cart/add_item.ts`
and `server/src/flows/checkout/checkout.ts`; on the client, `client/src/flows/cart/add_item.ts` and
`client/src/flows/checkout/place_order.ts`. A new UI flow follows
[docs/recipes/add-ui-flow-and-event.md](./docs/recipes/add-ui-flow-and-event.md). Pages, read hooks
and UI flows carry the story tags (`@story`, `@actor`, `@screen`, `@reads`): keep them when you
move or rename one.

Both packages are built on `@skuldai/*` only (`@skuldai/flows`, `@skuldai/flows-hoa`,
`@skuldai/http-trigger`, `@skuldai/dom-trigger`, exact pins): add no other flows package.

## The shop UI, stories and screens

Eight screens, one page each in `client/src/pages/`: Sign In (`/login`), Sign Up (`/signup`),
Catalogue (`/`), Product (`/products/:id`), Cart (`/cart`), Checkout (`/checkout`), Orders
(`/orders`), Order (`/orders/:id`). The last four need a signed-in customer (`RequireAuth`).

Six user stories, told by the story tags: Sign in, Create an account, Browse products, Buy a
product, Manage the cart, Track an order. The tags go in the header comment, after the summary and
the `ACTIONS:` list and before `@tag feature:`:

- `@story <Title> #<n>`: the story of a UI flow, page, read hook or server flow, and its place in it.
- `@actor <Name>`: who performs it (`Visitor`, `Customer`, `Payment provider`).
- `@screen <Name> (<route>)`: on a UI flow, the screen it starts on and, on a second line, the
  screen it leads to; on a page, the screen it is. Use the eight names above exactly: a new
  spelling is a new screen.
- `@reads <server flow id>`: on a page or a read hook, only for a read the code does not show as
  a plain `GET`. Never write the server flows a UI flow calls: they are read from its actions.

Discount codes are decided by the server only: the cart previews one with
`GET /api/cart?discountCode=`, checkout redeems it (`POST /api/checkout` `{ discountCode }`), the
order keeps `discount: { code, amountCents }`. The client holds only the accepted code (`shopUi`
slice) and never computes a discount.

Each screen has a print-screen at `.skuld/screens/<slug>.png` (the `@screen` name in lowercase
with dashes: `Sign In` is `sign-in.png`; 1440x900, 1x). `npm run screens:capture` writes them from
the seeded shop (real server flows and client build, in-memory shop data, headless Chrome; needs
`npm run build`). When you add or rename a `@screen`, add its state to `STATES` in
`scripts/screens-capture.mjs`; when a change alters how a screen looks, run the capture and leave
the new PNGs in the change. Never edit a PNG by hand.

## Before you finish

From the repo root. Unset the database variables for test runs: tests are offline.

| Command | Must be | When |
|---|---|---|
| `env -u MONGODB_URI -u MONGODB_DB npm test` | green (server Jest, then client Vitest) | always |
| `npm run typecheck` | clean | always |
| `npm run build` | succeeds | always |
| `npm run lint` | 0 errors, 0 warnings | client change |
| `npm run contracts:check` | fresh | a server flow's `triggers`, `input` or `output` changed (run `npm run contracts`) |
| `npm run events:check` | fresh | a client flow's `triggers` or `input` changed (run `npm run events`) |
| `npm run tokens:check` | fresh | `client/src/tokens/tokens.json` changed (run `npm run tokens`) |
| `npm run build-storybook` | succeeds | a story or `.storybook/` changed |
| `npm run size` | within budget | the UI-flows runtime or its dependencies changed |
| `npm run screens:capture -- --check` | every screen has its PNG, no PNG without a screen | a `@screen` tag or a screen's look changed (run `npm run build`, then `npm run screens:capture`) |

## The two ratchets

- **Server**: `server/tests/architecture.test.ts` scans `server/src` (ARCH-001…008). No baseline:
  zero violations.
- **Client**: `client/tests/architecture.test.ts` scans `client/src` (UI-001…008, UIF-001) against
  `client/tests/architecture.baseline.json`. The baseline can only go down and is empty. Do not
  add entries; if you fix a baselined violation, lower its entry in the same change.

Fix the code, not the test. If a rule must change, change it on purpose in the package's
ARCHITECTURE.md and in its checker together.

## Generated files: never edit by hand

`client/src/infra/contracts.gen.ts`, `client/src/events/events.gen.ts`,
`client/src/tokens/tokens.gen.css`, `client/src/tokens/tailwind.gen.ts`, `.skuld/screens/*.png`
(written by `npm run screens:capture`).

## Secrets

Never commit secrets; credentials come from the environment (see `server/.env.example`). Never read
or print `.env` files.

## Explain your PR in Skuld
When you finish a task and have pushed your last commit:
1. Call get_change with the PR number to get the changed flow ids and action keys.
2. Call explain_change with headSha = the commit you just pushed (git rev-parse HEAD).
   - intent: why this change exists, in 2-4 sentences. Not a list of files.
   - flows / actions: one note per thing a reviewer should look at, using ids from get_change.
   - risks: what could break, and what you did not verify.
   - tests: what you ran and the real outcome. If you did not run tests, say not_run.
3. Say only what the code in this PR does. Do not describe changes you did not make.
4. If you push again, call explain_change again for the new commit.
If a call returns unknown_ref or stale_head, fix the call; do not skip the explanation.
