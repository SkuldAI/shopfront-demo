/**
 * Archives an order: it leaves the customer's list of orders. Nothing is deleted.
 *
 * ACTIONS:
 *   • archiveOrderOnServer  server flow `orders/archive_order` (timeout 8 s; on any error but an
 *                           abort: explainOrderFailure, which ends the flow)
 *   • showOrderArchived     cache: the orders are read again; toast
 *
 * @remarks Emitted by `OrderList` and by `OrderDetails`. Concurrency `queue`: archiving two orders
 * in a row archives both. No retry: the call carries no idempotency key. The order comes back with
 * `orders/unarchive_order`.
 *
 * @story Track an order #2
 * @actor Customer
 * @screen Orders (/orders)
 *
 * @tag feature:orders
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { archiveOrderOnServer } from '@/actions/orders/archiveOrderOnServer';
import { explainOrderFailure } from '@/actions/orders/explainOrderFailure';
import { showOrderArchived } from '@/actions/orders/showOrderArchived';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'orders.archive-order', concurrency: 'queue' }];

export const input = z.object({
  orderId: z.string().min(1).describe('Id of the order to archive.'),
});

export default [
  withFallback(withTimeout(archiveOrderOnServer as Action, { ms: 8000 }), explainOrderFailure as Action, { fallbackOn: isNotAbort }),
  showOrderArchived,
];
