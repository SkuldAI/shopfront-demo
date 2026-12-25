# Recipes

Recipes that span server and client (a typed endpoint with its UI flow) are in the repo-root [`docs/recipes/`](../../docs/recipes/). This file is the server side only.

Step-by-step recipes for the common changes. Rules live in [ARCHITECTURE.md](../ARCHITECTURE.md);
agents start with [AGENTS.md](../AGENTS.md). After any recipe run `npm test`, `npm run typecheck`
and `npm run build`.

## Add an endpoint

1. Create `src/flows/<domain>/<verb>_<noun>.ts` with a FLOW MAP header (route, `ACTIONS:`, and a
   `STATE:` block if you use state). Copy `src/flows/cart/add_item.ts`.
2. `export const triggers = [{ type: 'http', method: 'POST', path: '<plural>' }]`: the `/api/`
   prefix is added for you.
3. `export default [...]`: add `handleJson` if you read the body, `requireSession` if you need the
   signed-in customer.
4. Write flow-local steps as named functions. Take only the ports you need:
   `unsafe: Pick<Unsafe, 'models'>`.
5. End with a formatter returning `{ response: { result, success: true } }`.

No route table to update: `registerFolder` discovers the file at boot.

## Add a flow with `input` / `output` and regenerate the contracts

Models: `src/flows/cart/add_item.ts` (a body) and `src/flows/orders/get_order.ts` (a route
parameter). The snippets are from those files.

1. Export the schemas after `triggers`. Flows may import `zod`; keep shared limits and patterns as
   constants in `src/lib/` (`OBJECT_ID_PATTERN` in `lib/objectId.ts`).

   ```ts
   import { z } from 'zod';
   import { OBJECT_ID_PATTERN } from '@lib/objectId';
   import { parseInput, shapeOutput } from '@lib/validate';

   export const triggers = [{ type: 'http', method: 'POST', path: 'cart/items' }];
   export const input = z.object({
       productId: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid product id'),
       quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY).default(1),
   });
   export const output = z.object({ items: z.array(z.object({ /* … */ })), itemCount: z.number().int() /* … */ });
   ```

   Write each zod message without the field name: `parseInput` answers `<field>: <message>`
   (`productId: must be a valid product id`).

2. Validate in a flow-local step, after `handleJson` (and after auth, so an anonymous request gets
   401 before 400).

   ```ts
   function validateAddItem(data: { body?: unknown }) {
       const item = parseInput(input, data.body);                  // throws HttpError(400)
       return { ...data, input: item, productId: item.productId };
   }
   ```

   `input` is ONE object. A route parameter is declared in `input` and parsed from `data.params`,
   as `get_order` does (`GET /api/orders/:id`):

   ```ts
   return { ...data, input: parseInput(input, { id: data.params?.id }) };
   ```

   A route parameter AND a body go in the same schema and are parsed together
   (`parseInput(input, { ...data.body, id: data.params?.id })`); no flow here needs that today.

3. Shape the result in the terminal step. Unknown keys are dropped; a mismatch throws (500).

   ```ts
   function formatCart(data: { cart: CartResponse }) {
       return { response: { result: shapeOutput(output, data.cart), success: true } };
   }
   ```

   A create answers 201: `return { status: 201, response: { … } }` (see `formatCheckout` in
   `checkout/checkout.ts`).

4. List both steps in the FLOW MAP `ACTIONS:` block, in array order.
5. Run `npm run contracts` (here or at the repo root). It rewrites
   `client/src/infra/contracts.gen.ts` with the flow id (`cart/add_item`), method, path and
   the types of `input` / `output`. Commit that file. Do not edit it by hand.
6. `npm run contracts:check` and `npm test` must pass: both fail when the generated file is stale.

Also: a flow with no `input` / `output` gets `unknown` in the contract. Only flows with an `http`
trigger are listed. Flows never import each other, so a shape shared by two flows is repeated in
both files. The codegen throws for a zod type it cannot print instead of emitting `any`.

## Make a write idempotent

No flow uses `withIdempotency` yet, so there is no file to copy: this recipe is the pattern. The
example wraps the order write of `checkout/checkout` (`createPendingOrder`); it is not in that
file. The store (`unsafe.idempotency`, `src/infra/idempotency.ts`) and the helpers in
`src/lib/idempotency.ts` exist and are tested.

1. Wrap the write in the flow array. Give an explicit `scope` (the flow id) and a per-caller key:

   ```ts
   withIdempotencyResponse(
       withIdempotency(createPendingOrder as Action, {
           scope: 'checkout/checkout',
           key: customerIdempotencyKey,              // '<customerId>:<Idempotency-Key header>'
           fingerprint: (data: any) => data.lines,
           ttlMs: IDEMPOTENCY_TTL_MS,
       }),
   ),
   ```

   `accountIdempotencyKey` (`lib/idempotency.ts`) builds `<accountId>:<key>` from `data.account`
   (no flow sets one today). A shop flow has `data.customer`: add a pure
   `customerIdempotencyKey` next to it that returns `<customerId>:<key>` the same way.
2. Make the wrapped action return only what may be stored for 24 h: `return { order }`, not
   `{ ...data, order }` (`data.headers` holds the bearer token).
3. Write `withIdempotencyResponse` in your flow file with `defineHoa` from `@skuldai/flows-hoa`:
   it runs the inner action and, when the thrown error passes `isIdempotencyError`, throws
   `idempotencyHttpError(error)` instead: the error's own status (409 / 422), its `description`,
   and a JSON body with `code`. Do not use `withFallback` for this, and never send the error's
   `message`.
4. With a retry around it: `withRetry(withIdempotency(…), { maxAttempts: 3, idempotent: 'via-key', retryOn })`.
5. The FLOW MAP bullet is the inner action name (`createPendingOrder`).
6. Test with fakes (`fakePorts()` in `tests/support/fakes.ts` has an in-memory idempotency store):
   a replay, 422 for another input, 409 while the first is running, no key, a failed write that
   releases the key, keys of two callers. `tests/lib/validate.test.ts` covers the helpers.

## Add a reusable action

1. Create `src/actions/<domain>/<verb>.ts` exporting one named `async function`.
2. Import only `@lib/*` (values) and types. Everything else comes from `unsafe`.
3. Use the action in at least one flow (an unused export fails `npm test`).
4. Add `tests/actions/<verb>.test.ts` with a plain fake of the ports you declared, no module mocks.

## Add a pure helper

Put it in `src/lib/<name>.ts`. No I/O, no clock, no env, no randomness, no module state. If you need
the time or a random value, take it as a parameter and let the action pass `unsafe.clock.now()` or
`unsafe.ids.uuid()`.

## Add a port (a new dependency, for example a mailer)

An example: this starter has no `mail` port and no `src/infra/mail.ts`.

1. Add it to `Ports` in `src/infra/unsafe.ts` with a narrow, typed surface:
   `readonly mail: { readonly send: (to: string, subject: string, body: string) => Promise<void> }`.
2. Implement it in `src/infra/mail.ts` (SDK imports and env reads live here).
3. Build it in `buildPorts()` (`src/infra/ports.ts`). Do no I/O at build time.
4. If it needs a setting, add a getter to `src/infra/config.ts`, add it to `config` in `Ports`
   (`src/infra/unsafe.ts`) and to `buildPorts()`.
5. Actions declare `Pick<Unsafe, 'mail'>`. Tests pass `{ mail: { send: jest.fn() } }`.

## Add a model

1. Add the interface to `src/types/<name>.ts` and the model to `Models` in `src/types/common.ts`.
2. Create `src/infra/models/<Name>.ts` exporting `build<Name>Model(mongoose)`; reuse
   `mongoose.models.<Name>` if it is already compiled (see `Product.ts`).
3. Register it in `buildModels()` (`src/infra/models/index.ts`).
4. Actions use `unsafe.models.<Name>`. Never import the model class.

## Use `unsafe.state` (only when you must)

1. Add the key to `State` in `src/types/common.ts`.
2. One action writes it: `unsafe.state.thing = doc`. Declare `Pick<Unsafe, 'state'>`.
3. Declare it in every flow that uses that action: a `STATE (unsafe.state):` block listing
   `• thing      written by <action>` (the header block of `auth/login.ts` shows the format).
4. Keep documents here and a plain projection on `data`.

## Wrap a step with a HOA

```ts
import { withRetry, withTimeout, withFallback, withGuard } from '@skuldai/flows-hoa'; // 0.2.0
import type { Action } from '@skuldai/flows';

withRetry(withTimeout(fetchRate as Action, { ms: 2000 }), {
    maxAttempts: 3, idempotent: true, backoffMs: 200, retryOn: (e: any) => e?.code === 'ETIMEOUT',
}),
withFallback(fetchLive as Action, fetchCached as Action),
withGuard((data: any) => data.amount > 0, chargeCard as Action),
```

These four lines are an illustration (`fetchRate`, `fetchLive`, `fetchCached` and `chargeCard` do
not exist in this repo), and no flow in `src/flows/` wraps a step with a HOA yet.

Only inside a flow array. `idempotent: true` is a promise that repeating the step is safe: only for
reads. For a write behind an idempotency key use `idempotent: 'via-key'` with `withIdempotency`
inside (see "Make a write idempotent"). The FLOW MAP bullet uses the innermost action name. See
section 6 of ARCHITECTURE.md for the ordering rules.

## Add an interval trigger

`src/triggers/` holds no file today (HTTP is the only trigger, wired in `index.ts`), so there is
no file to copy.

1. Create `src/triggers/<name>.ts` exporting `start<Name>(flows, ports)`. Read settings through
   `ports.config` (add the getter to `infra/config.ts`; make the trigger opt-in), log through
   `ports.log`. The flow it runs needs no `triggers` export.
2. Run flows with `flows.execute(name, data, {})`: the scope is `{}`, never the ports.
3. Keep a re-entrancy guard in a closure variable, not module state.
4. Start it from `index.ts` after `registerFolder`.

## Add or change a script (seed, migrate)

Scripts live in the repo-root `scripts/`, run through `scripts/run-in-server.mjs`, and boot with
`const ports = await bootPorts()` from `@infra/boot`. Use `ports.models`. Disconnect with
`disconnectMongo()` (from `@infra/mongo`) or `mongoose.disconnect()` when done.

## Test an action

```ts
const unsafe = { models: { Product: { findOne: jest.fn().mockResolvedValue(null), base: { isValidObjectId: () => true } } } } as any;
await expect(loadProduct({ productId: 'p1' }, unsafe)).rejects.toMatchObject({ status: 404 });
```

Tests under `tests/actions/` pass plain fakes for the ports an action declares (the shop ones use
the in-memory collections of `tests/support/shopFakes.ts`).
`tests/infra/` builds the real ports and the real Mongoose models without a connection. Flow-level tests
(`tests/boot/flows-v4.test.ts`, `tests/flows/*.test.ts`) build `new Flows({ ports })` with fake
ports (`tests/support/fakes.ts`) and execute the real flow arrays. `tests/boot/http.test.ts`
and `tests/boot/shop_http.test.ts` run them over real HTTP on loopback with `HttpTrigger`. Nothing here needs a database.
