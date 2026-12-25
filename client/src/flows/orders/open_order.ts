/**
 * Opens an order the customer picked in their list of orders.
 *
 * ACTIONS:
 *   • openOrder           on to the page of that order
 *
 * @remarks Emitted by `OrderList`. No server call: the order page reads the order itself.
 *
 * @story Track an order #1
 * @actor Customer
 * @screen Orders (/orders)
 * @screen Order (/orders/:id)
 *
 * @tag feature:orders
 */
import { z } from 'zod';
import { openOrder } from '@/actions/orders/openOrder';

export const triggers = [{ type: 'dom', event: 'orders.open-order', concurrency: 'drop' }];

export const input = z.object({
  orderId: z.string().min(1).describe('Id of the order to open.'),
});

export default [
  openOrder,
];
