/**
 * Removes a line from the customer's cart.
 *
 * ACTIONS:
 *   • removeItemOnServer  server flow `cart/remove_item` (timeout 8 s; on any error but an
 *                         abort: explainCartFailure, which ends the flow)
 *   • showItemRemoved     cache: the cart is read again, discount included; toast
 *
 * @remarks Emitted by `CartView`. Concurrency `queue`: removing two lines in a row removes both.
 *
 * @story Manage the cart #1
 * @actor Customer
 * @screen Cart (/cart)
 *
 * @tag feature:cart
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainCartFailure } from '@/actions/cart/explainCartFailure';
import { removeItemOnServer } from '@/actions/cart/removeItemOnServer';
import { showItemRemoved } from '@/actions/cart/showItemRemoved';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'cart.remove-item', concurrency: 'queue' }];

export const input = z.object({
  productId: z.string().min(1).describe('Id of the product whose line is removed.'),
});

export default [
  withFallback(withTimeout(removeItemOnServer as Action, { ms: 8000 }), explainCartFailure as Action, { fallbackOn: isNotAbort }),
  showItemRemoved,
];
