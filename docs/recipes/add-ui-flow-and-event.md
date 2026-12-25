# Add a UI flow and an event

Goal: an "Add to cart" button on a product card. The component emits a **command**; a **UI flow**
does the work and announces a **fact**.

The shop already has this feature: [`client/src/flows/cart/add_item.ts`](../../client/src/flows/cart/add_item.ts)
and its actions in `client/src/actions/cart/`. The recipe rebuilds it step by step, with a fact
added to show how one is announced (the app's own flow announces none); two flows with that fact
are test fixtures, in [`client/tests/support/fixtureFlows.ts`](../../client/tests/support/fixtureFlows.ts).
The server flow this recipe calls:
[`server/src/flows/cart/add_item.ts`](../../server/src/flows/cart/add_item.ts).

Rules: [`client/ARCHITECTURE.md`](../../client/ARCHITECTURE.md) sections 3 to 8.

## 1. Name the events

- Command (present tense, asks): `cart.add-item`, detail `{ productId, quantity }`.
- Fact (past tense, happened): `cart.item-added`, detail `{ productId }`. Add a fact only when
  somebody listens to it: a dom trigger nobody emits is reported as a warning (UI-006).

## 2. Write the actions

One file per action in `client/src/actions/cart/`. An action imports only `@/lib/*` (a store
action comes from `@/lib/storeActions`); everything else is a port.

```ts
// client/src/actions/cart/addItemOnServer.ts
import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

export async function addItemOnServer<T extends TriggerData<{ productId: string; quantity: number }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const cart = await unsafe.server.call('cart/add_item', {
    input: data.detail,
    signal: signalOf(ctx),
    runId: data.runId,
  });
  return { ...data, cart };
}
```

`'cart/add_item'` is in the contract (`client/src/infra/contracts.gen.ts`), so the input and the
result are typed. For a server flow that does not exist yet, see
[Add a server flow with `input` / `output`](./add-server-flow-with-contracts.md).

The other steps, one file each:

- `showCart`: put the returned cart in the query cache through `unsafe.cache.set` (the key comes
  from `@/lib/queryKeys`) and toast with `unsafe.toast.show('cart.added', 'success')`. The
  argument is an i18n KEY, added to `en.json` and `he.json`.
- `explainAddFailure`: the fallback. Tell the user with `unsafe.toast.show('cart.addFailed',
  'error')`, report to `unsafe.monitor`, and return `{ ...data, $$: { done: true } }` so the
  success steps do not run.
- `announceAdded`: `unsafe.dom.emit('cart.item-added', { productId: data.detail.productId })`.

No `document`, `window`, `fetch`, storage or React in an action (UIF-001).

## 3. Write the flow

```ts
// client/src/flows/cart/add_item.ts
/**
 * FLOW MAP
 *   DOM  flows:cart.add-item    (command, emitted by ProductList)
 *   concurrency: drop
 *   detail: { productId, quantity }
 *
 *   ACTIONS:
 *     • addItemOnServer           server flow cart/add_item (timeout 8 s; on any error but an
 *                                 abort: explainAddFailure, which ends the flow)
 *     • showCart                  cache: the new cart, toast
 *     • announceAdded             emit flows:cart.item-added
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { addItemOnServer } from '@/actions/cart/addItemOnServer';
import { explainAddFailure } from '@/actions/cart/explainAddFailure';
import { showCart } from '@/actions/cart/showCart';
import { announceAdded } from '@/actions/cart/announceAdded';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'cart.add-item', concurrency: 'drop' }];

export const input = z.object({ productId: z.string().min(1), quantity: z.number().int().min(1) });

export default [
  withFallback(
    withTimeout(addItemOnServer as Action, { ms: 8000 }),
    explainAddFailure as Action,
    { fallbackOn: isNotAbort },
  ),
  showCart,
  announceAdded,
];
```

- The file path is the flow id. `main.tsx` picks the file up from its glob: nothing to register.
- `input` validates the detail before the flow starts. Always export one.
- **Retry a write only behind an idempotency key.** Adding to a cart twice adds twice, and the
  server flow `cart/add_item` does not take an `Idempotency-Key`, so this flow has no `withRetry`:
  a timeout does not tell you whether the server wrote. When the server flow is wrapped with
  `withIdempotency`, add an action that puts `unsafe.ids.uuid()` on `data.idempotencyKey` before
  the call, pass it as `idempotencyKey`, and wrap the call:
  `withRetry(withTimeout(…), { maxAttempts: 3, idempotent: 'via-key', backoffMs: 1000, factor: 2, jitter: false, retryOn: isTransient })`.
- `fallbackOn: isNotAbort`: leaving the page aborts the run, and an abort is not a failure.
- Route scoping: add the prefix `'cart/'` to `ROUTE_SCOPED` in `client/src/triggers/dom.ts` and
  wrap the page in `<FlowScope prefix="cart/">`. If the flow navigates between pages while it
  runs, hold the scope in their shared layout route. Leave a flow unscoped only if it must run
  everywhere.

## 4. Regenerate the event map

```bash
npm run events          # writes client/src/events/events.gen.ts
```

Now `emit('cart.add-item', { productId, quantity })` type-checks, and a typo in the name or the
detail does not.

## 5. Emit from the organism

Only organisms emit. A product card is a molecule: give it an `onAdd` callback, and let the
organism that lists the products turn it into the event.

```tsx
// ProductList.tsx (organism)
const root = useRef<HTMLDivElement>(null);
const emit = useEmit(root);
const adding = useFlowStatus('cart.add-item');
…
<div ref={root} className="space-y-3">
  <ProductCard … isBusy={adding.isPending} onAdd={(product) => emit('cart.add-item', { productId: product._id, quantity: 1 })} />
</div>
```

Pending and error states come from `useFlowStatus`: the flow sets no loading flag.

## 6. Test it

- **Flow test** (Node, `client/tests/flows/`): run the real flow with `fakePorts()` and
  `startApp()` from `client/tests/support/appFlows.ts` (for a route-scoped flow:
  `startRuntime(fakes, { modules: flowModules, scoped: ROUTE_SCOPED, hold: 'cart/' })`). Cover the happy path, the fallback and the abort (and, with a retry,
  that every attempt sends the same key).
  [`client/tests/triggers/dom.test.ts`](../../client/tests/triggers/dom.test.ts) shows the
  pattern on the fixture flows.
- **Story** with a play function, next to the organism:

```ts
export const Add: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click((await canvas.findAllByRole('button', { name: 'Add to cart' }))[0]!);
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'cart.add-item', detail: { productId: 'p1', quantity: 1 } }]);
  },
};
```

`npm test` runs the story and checks the captured event against the flow's `input` (the event
contract test). A new flow adds itself to a few lists the tests keep: the samples and the
concurrency map in `client/tests/contracts/events.test.ts`, the flow list in
`client/tests/triggers/dom.test.ts`, and, when it calls a new server flow, the server calls in
`client/tests/contracts/server.test.ts`. Give it a test in `client/tests/flows/<domain>/` and one
per new action in `client/tests/actions/<domain>/` (`startApp()` in
`client/tests/support/appFlows.ts` runs the real flows on fake ports).

Tag the flow for the story map, after the FLOW MAP box in its header: `@story <title> #<step>`,
`@actor`, one or two `@screen <Name> (<route>)` lines (where it starts, where it ends), then
`@tag feature:<name>`. A page carries `@story`, `@actor`, `@screen` above its default export.

## 7. Check

```bash
npm run events:check && npm --prefix client run typecheck && npm --prefix client run lint && npm --prefix client test
```
