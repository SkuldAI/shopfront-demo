/**
 * Starts a purchase from the catalogue: opens the product for a customer, asks a visitor to sign in.
 *
 * ACTIONS:
 *   • requireCustomer     a visitor is sent to the sign-in screen and the flow ends
 *   • openProduct         on to the product page
 *
 * @remarks Emitted by `ProductList` (the "Buy" control of a product in stock). No server call.
 *
 * @story Buy a product #1
 * @actor Customer
 * @screen Catalogue (/)
 * @screen Product (/products/:id)
 *
 * @tag feature:catalogue
 */
import { z } from 'zod';
import { requireCustomer } from '@/actions/auth/requireCustomer';
import { openProduct } from '@/actions/catalogue/openProduct';

export const triggers = [{ type: 'dom', event: 'catalogue.buy-product', concurrency: 'drop' }];

export const input = z.object({
  productId: z.string().min(1).describe('Id of the product the customer wants to buy.'),
});

export default [
  requireCustomer,
  openProduct,
];
