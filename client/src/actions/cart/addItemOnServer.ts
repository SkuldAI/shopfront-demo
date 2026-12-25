import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Adds the product to the customer's cart on the server.
 *
 * @reads data.detail - the product id and the quantity to add
 * @writes data.cart - the cart after the write
 * @effect server.call - server flow `cart/add_item`; 409 when the stock is short, 400 over the limit per line
 * @idempotency Not safe to repeat: every call adds the quantity again, and the server flow takes no key.
 */
export async function addItemOnServer<T extends TriggerData<{ productId: string; quantity: number }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const cart = await unsafe.server.call('cart/add_item', { input: data.detail, signal: signalOf(ctx), runId: data.runId });
  return { ...data, cart };
}
