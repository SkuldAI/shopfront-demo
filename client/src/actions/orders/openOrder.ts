import type { Unsafe } from '@/infra/unsafe';

/**
 * Opens the page of an order.
 *
 * @reads data.orderId - the order that was just placed
 * @reads data.detail.orderId - else the order the customer chose in the list
 * @effect nav.go - `/orders/<orderId>`
 */
export function openOrder<T extends { orderId?: string; detail?: { orderId?: string } }>(data: T, unsafe: Pick<Unsafe, 'nav'>) {
  const orderId = data.orderId ?? data.detail?.orderId;
  if (!orderId) throw new Error('openOrder: no order id on the flow data');

  unsafe.nav.go(`/orders/${encodeURIComponent(orderId)}`);
  return data;
}
