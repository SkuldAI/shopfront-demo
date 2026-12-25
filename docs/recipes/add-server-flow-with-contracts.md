# Add a server flow with `input` / `output` and regenerate the contracts

Goal: `PATCH /api/cart/items/:productId` (set the quantity of a cart line), callable from a UI
flow as `unsafe.server.call('cart/set_quantity', { input: { productId, quantity } })` with full
types. Reference: [`server/src/flows/cart/add_item.ts`](../../server/src/flows/cart/add_item.ts).

Rules: [`server/ARCHITECTURE.md`](../../server/ARCHITECTURE.md).

## 1. Write the flow

```ts
// server/src/flows/cart/set_quantity.ts
/**
 * FLOW MAP header: the route and an ACTIONS list that matches the array in order (plus a STATE
 * block when an action writes `unsafe.state`). Copy the box of add_item.ts.
 */
import { z } from 'zod';
import { handleJson } from '@skuldai/http-trigger/dist';
import { requireSession } from '@actions/auth/requireSession';
import { loadCart } from '@actions/cart/loadCart';
import { HttpError } from '@lib/httpError';
import { OBJECT_ID_PATTERN } from '@lib/objectId';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { CartResponse } from '@type/cart';
import type { CustomerResponse } from '@type/customer';

export const triggers = [{ type: 'http', method: 'PATCH', path: 'cart/items/:productId' }];

export const input = z.object({
    productId: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid product id'),
    quantity: z.number().int().min(1).max(20),
});

// The cart shape is repeated on purpose: flows never import each other.
export const output = z.object({
    items: z.array(z.object({
        productId: z.string(), name: z.string(), unitPriceCents: z.number().int(),
        quantity: z.number().int(), lineTotalCents: z.number().int(),
    })),
    itemCount: z.number().int(), subtotalCents: z.number().int(), currency: z.string(),
});

export default [requireSession, handleJson, validateSetQuantity, setQuantity, loadCart, formatCart];

type SetQuantityInput = z.infer<typeof input>;

// The route parameter and the body are validated as ONE object.
function validateSetQuantity(data: { params?: Record<string, string>; body?: unknown }) {
    return { ...data, input: parseInput(input, { ...(data.body as object), productId: data.params?.productId }) };
}

async function setQuantity(data: { customer: CustomerResponse; input: SetQuantityInput }, unsafe: Pick<Unsafe, 'models'>) {
    const result = await unsafe.models.Cart.updateOne(
        { customerId: data.customer._id, 'items.productId': data.input.productId },
        { $set: { 'items.$.quantity': data.input.quantity } },
    );
    if (result.matchedCount !== 1) throw new HttpError(404, 'that product is not in the cart');
    return data;
}

function formatCart(data: { cart: CartResponse }) {
    return { response: { result: shapeOutput(output, data.cart), success: true } };
}
```

- `input` is THE validation: `parseInput(input, …)` answers 400 with the first issues, as
  `<field>: <message>`. Validate `data.params` for route parameters, `data.body` (after
  `handleJson`) for a body, or both merged into one object, as above. The client sends one
  `input` object: `:params` of the path are taken from it, the rest is the body (or the query
  string for a GET).
- `output` is THE response shape: `shapeOutput(output, …)` drops unknown keys, so nothing leaks
  that the contract does not name.
- The schemas live in the flow file. `lib/` stays free of zod (`lib/validate.ts` is structural).
- A step never calls another action: `loadCart` is its own entry in the array, after the write.
- Something that is not the customer's answers 404, not 403 (see `orders/get_order.ts`).

## 2. Make the write safe to retry

Setting a quantity is naturally repeatable (the same request twice leaves the same cart), like a
`PUT` of the same fields or a delete by id: it needs nothing more.

A write that is NOT repeatable (it creates something, or adds to something) must honour the
`Idempotency-Key` a UI flow sends when it wraps the call in `withRetry`, or a retry after a
timeout writes twice. Wrap that one step in the flow array with `withIdempotency` from
`@skuldai/flows-hoa`; it reads the store on `unsafe.idempotency`. Give it a `scope` (the flow
id), a `key` that includes who is asking (so two customers can never share a key), a
`fingerprint` of the validated input and a `ttlMs`. The wrapped action must return ONLY what may
be stored (the result, not `{ ...data, … }`: `data` carries the request headers). No shop flow
does this yet; the pure helpers are in `server/src/lib/idempotency.ts`, and the HOA rules are in
[`server/ARCHITECTURE.md`](../../server/ARCHITECTURE.md).

## 3. Test it

`server/tests/flows/<name>.test.ts`: execute the flow with `new Flows({ ports })` and the fake
ports of `server/tests/support/shopFakes.ts`. Cover the happy path, a bad input (400), "not
yours" (404) and, when the write is idempotent, the replay and the conflict. See
[`cart.test.ts`](../../server/tests/flows/cart.test.ts).

## 4. Regenerate the contracts

```bash
npm run contracts        # from the repo root: writes client/src/infra/contracts.gen.ts
```

Commit the generated file. It now has:

```ts
'cart/set_quantity': { method: 'PATCH'; path: 'cart/items/:productId'; input: { productId: string; quantity: number }; output: { items: { … }[]; itemCount: number; … } };
```

A flow without `input` / `output` still appears, typed `unknown`.

## 5. Check

```bash
env -u MONGODB_URI -u MONGODB_DB npm test    # includes the architecture scan and the stale-contract tests
npm run typecheck && npm run build
npm run contracts:check                      # fails when contracts.gen.ts is stale
```

Then call it from the client: [Add a UI flow and an event](./add-ui-flow-and-event.md).
