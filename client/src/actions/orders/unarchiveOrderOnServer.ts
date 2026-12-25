import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Restores one of the customer's archived orders on the server: it is listed again.
 *
 * @reads data.detail.orderId - the order to restore
 * @writes data.restored - the order id, no longer archived
 * @effect server.call - server flow `orders/unarchive_order`; 404 when the order is not the customer's
 */
export async function unarchiveOrderOnServer<T extends TriggerData<{ orderId: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const restored = await unsafe.server.call('orders/unarchive_order', { input: { id: data.detail.orderId }, signal: signalOf(ctx), runId: data.runId });
  return { ...data, restored };
}
