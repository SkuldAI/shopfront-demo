/**
 * Places the order for the cart, with the applied discount code, and opens the new order.
 *
 * ACTIONS:
 *   • placeOrderOnServer  server flow `checkout/checkout` (timeout 15 s; on any error but an
 *                         abort: explainCheckoutFailure, which ends the flow)
 *   • showOrderPlaced     store: the code is used; cache: cart and orders are read again; toast
 *   • openOrder           on to the page of the new order
 *
 * @remarks Emitted by `CheckoutSummary`. Concurrency `drop`: a double click orders once. No
 * retry: the server flow takes no idempotency key, and a second call would be a second order.
 * The order is `pending` until the payment provider calls `payments/webhook`.
 *
 * @story Buy a product #6
 * @actor Customer
 * @screen Checkout (/checkout)
 * @screen Order (/orders/:id)
 *
 * @tag feature:checkout
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainCheckoutFailure } from '@/actions/checkout/explainCheckoutFailure';
import { placeOrderOnServer } from '@/actions/checkout/placeOrderOnServer';
import { showOrderPlaced } from '@/actions/checkout/showOrderPlaced';
import { openOrder } from '@/actions/orders/openOrder';
import { MAX_DISCOUNT_CODE_LENGTH } from '@/lib/discount';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'checkout.place-order', concurrency: 'drop' }];

export const input = z.object({
  discountCode: z.string().trim().min(1).max(MAX_DISCOUNT_CODE_LENGTH).optional().describe('The applied discount code; left out without one.'),
});

export default [
  withFallback(withTimeout(placeOrderOnServer as Action, { ms: 15000 }), explainCheckoutFailure as Action, { fallbackOn: isNotAbort }),
  showOrderPlaced,
  openOrder,
];
