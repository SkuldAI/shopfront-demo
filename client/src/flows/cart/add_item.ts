/**
 * Adds a product to the customer's cart from the product page.
 *
 * ACTIONS:
 *   • requireCustomer     a visitor is sent to the sign-in screen and the flow ends
 *   • addItemOnServer     server flow `cart/add_item` (timeout 8 s; on any error but an abort:
 *                         explainCartFailure, which ends the flow)
 *   • showItemAdded       cache: the cart is read again; toast
 *
 * @remarks Emitted by `ProductDetails`. Concurrency `drop`: a double click adds once. No retry:
 * the server flow takes no idempotency key, and adding twice adds twice.
 *
 * @story Buy a product #2
 * @actor Customer
 * @screen Product (/products/:id)
 *
 * @tag feature:cart
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { requireCustomer } from '@/actions/auth/requireCustomer';
import { addItemOnServer } from '@/actions/cart/addItemOnServer';
import { explainCartFailure } from '@/actions/cart/explainCartFailure';
import { showItemAdded } from '@/actions/cart/showItemAdded';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'cart.add-item', concurrency: 'drop' }];

export const input = z.object({
  productId: z.string().min(1).describe('Id of the product to add.'),
  quantity: z.number().int().min(1).max(20).describe('Units to add; the server allows 20 per line.'),
});

export default [
  requireCustomer,
  withFallback(withTimeout(addItemOnServer as Action, { ms: 8000 }), explainCartFailure as Action, { fallbackOn: isNotAbort }),
  showItemAdded,
];
