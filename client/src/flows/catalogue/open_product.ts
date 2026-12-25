/**
 * Opens the page of a product the visitor picked in the catalogue.
 *
 * ACTIONS:
 *   • openProduct         on to the product page
 *
 * @remarks Emitted by `ProductList` (the "Details" control of a product). No server call: the
 * product page reads the product itself.
 *
 * @story Browse products #2
 * @actor Visitor
 * @screen Catalogue (/)
 * @screen Product (/products/:id)
 *
 * @tag feature:catalogue
 */
import { z } from 'zod';
import { openProduct } from '@/actions/catalogue/openProduct';

export const triggers = [{ type: 'dom', event: 'catalogue.open-product', concurrency: 'drop' }];

export const input = z.object({
  productId: z.string().min(1).describe('Id of the product to open.'),
});

export default [
  openProduct,
];
