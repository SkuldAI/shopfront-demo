/**
 * Takes the visitor back to the catalogue to keep browsing.
 *
 * ACTIONS:
 *   • openCatalogue       on to the catalogue
 *
 * @remarks Emitted by `ProductDetails`, and by the empty cart (`CartView`) and the order page
 * (`OrderDetails`). No server call.
 *
 * @story Browse products #3
 * @actor Visitor
 * @screen Product (/products/:id)
 * @screen Catalogue (/)
 *
 * @tag feature:catalogue
 */
import { z } from 'zod';
import { openCatalogue } from '@/actions/catalogue/openCatalogue';

export const triggers = [{ type: 'dom', event: 'catalogue.continue-shopping', concurrency: 'drop' }];

export const input = z.object({});

export default [
  openCatalogue,
];
