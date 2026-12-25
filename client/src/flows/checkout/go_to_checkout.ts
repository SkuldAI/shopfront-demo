/**
 * Takes the customer from the cart to the checkout.
 *
 * ACTIONS:
 *   • openCheckout        on to the checkout
 *
 * @remarks Emitted by `CartView`. No server call: the applied discount code stays in the store
 * and the checkout reads the cart with it.
 *
 * @story Buy a product #4
 * @actor Customer
 * @screen Cart (/cart)
 * @screen Checkout (/checkout)
 *
 * @tag feature:checkout
 */
import { z } from 'zod';
import { openCheckout } from '@/actions/checkout/openCheckout';

export const triggers = [{ type: 'dom', event: 'checkout.start', concurrency: 'drop' }];

export const input = z.object({});

export default [
  openCheckout,
];
