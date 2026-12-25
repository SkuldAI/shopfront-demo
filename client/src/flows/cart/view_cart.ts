/**
 * Opens the cart from the product page.
 *
 * ACTIONS:
 *   • openCart            on to the cart
 *
 * @remarks Emitted by `ProductDetails`. No server call: the cart page reads the cart itself.
 *
 * @story Buy a product #3
 * @actor Customer
 * @screen Product (/products/:id)
 * @screen Cart (/cart)
 *
 * @tag feature:cart
 */
import { z } from 'zod';
import { openCart } from '@/actions/cart/openCart';

export const triggers = [{ type: 'dom', event: 'cart.view', concurrency: 'drop' }];

export const input = z.object({});

export default [
  openCart,
];
