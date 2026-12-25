import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Places the order for the customer's cart on the server.
 *
 * @reads data.detail.discountCode - the applied discount code, when there is one
 * @writes data.order - the pending order, with its totals and the redeemed discount
 * @writes data.orderId - the id of that order
 * @effect server.call - server flow `checkout/checkout`; 400 empty cart or `discount_*`, 409 stock changed
 * @idempotency Not safe to repeat: every call creates an order, and the server flow takes no key.
 */
export async function placeOrderOnServer<T extends TriggerData<{ discountCode?: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const { discountCode } = data.detail;
  const { order } = await unsafe.server.call('checkout/checkout', {
    input: discountCode ? { discountCode } : {},
    signal: signalOf(ctx),
    runId: data.runId,
  });
  return { ...data, order, orderId: order._id };
}
