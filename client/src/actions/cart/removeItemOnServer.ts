import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Removes the line of a product from the customer's cart on the server.
 *
 * @reads data.detail.productId - the product whose line is removed
 * @writes data.cart - the cart after the write
 * @effect server.call - server flow `cart/remove_item`; 404 when the product is not in the cart
 */
export async function removeItemOnServer<T extends TriggerData<{ productId: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const cart = await unsafe.server.call('cart/remove_item', { input: data.detail, signal: signalOf(ctx), runId: data.runId });
  return { ...data, cart };
}
