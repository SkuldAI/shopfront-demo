/**
 * Restores an archived order: it is back in the customer's list of orders.
 *
 * ACTIONS:
 *   • unarchiveOrderOnServer  server flow `orders/unarchive_order` (timeout 8 s; on any error but
 *                             an abort: explainOrderFailure, which ends the flow)
 *   • showOrderRestored       cache: the orders are read again; toast
 *
 * @remarks Emitted by `OrderList` (the archived orders) and by `OrderDetails`. Concurrency
 * `queue`: restoring two orders in a row restores both. No retry: the call carries no idempotency
 * key.
 *
 * @story Track an order #3
 * @actor Customer
 * @screen Orders (/orders)
 *
 * @tag feature:orders
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainOrderFailure } from '@/actions/orders/explainOrderFailure';
import { showOrderRestored } from '@/actions/orders/showOrderRestored';
import { unarchiveOrderOnServer } from '@/actions/orders/unarchiveOrderOnServer';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'orders.unarchive-order', concurrency: 'queue' }];

export const input = z.object({
  orderId: z.string().min(1).describe('Id of the order to restore.'),
});

export default [
  withFallback(withTimeout(unarchiveOrderOnServer as Action, { ms: 8000 }), explainOrderFailure as Action, { fallbackOn: isNotAbort }),
  showOrderRestored,
];
