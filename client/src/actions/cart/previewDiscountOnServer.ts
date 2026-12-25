import { normalizeDiscountCode } from '@/lib/discount';
import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Asks the server to price the cart with a discount code, without redeeming it.
 *
 * @reads data.detail.code - the code as the customer typed it
 * @writes data.discountCode - the code trimmed and in upper case
 * @writes data.cart - the cart with `discount` and `discountedSubtotalCents`
 * @effect server.call - server flow `cart/get_cart` with `discountCode`; 400 with a `discount_*` code when it is unusable
 */
export async function previewDiscountOnServer<T extends TriggerData<{ code: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const discountCode = normalizeDiscountCode(data.detail.code);
  const cart = await unsafe.server.call('cart/get_cart', { input: { discountCode }, signal: signalOf(ctx), runId: data.runId });
  return { ...data, discountCode, cart };
}
