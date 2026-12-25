/**
 * Takes the applied discount code off the cart.
 *
 * ACTIONS:
 *   • clearDiscount       store: no code; cache: the cart is read again without it; toast
 *
 * @remarks Emitted by `DiscountCodeForm`, on the cart and on the checkout. No server call:
 * applying a code redeems nothing, so there is nothing to undo.
 *
 * @story Manage the cart #3
 * @actor Customer
 * @screen Cart (/cart)
 *
 * @tag feature:cart
 */
import { z } from 'zod';
import { clearDiscount } from '@/actions/cart/clearDiscount';

export const triggers = [{ type: 'dom', event: 'cart.remove-discount', concurrency: 'drop' }];

export const input = z.object({});

export default [
  clearDiscount,
];
