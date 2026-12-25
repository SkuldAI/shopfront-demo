import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Archives one of the customer's orders on the server. The order is kept: it only leaves the list.
 *
 * @reads data.detail.orderId - the order to archive
 * @writes data.archived - the order id and the date it was archived
 * @effect server.call - server flow `orders/archive_order`; 404 when the order is not the customer's
 */
export async function archiveOrderOnServer<T extends TriggerData<{ orderId: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const archived = await unsafe.server.call('orders/archive_order', { input: { id: data.detail.orderId }, signal: signalOf(ctx), runId: data.runId });
  return { ...data, archived };
}
