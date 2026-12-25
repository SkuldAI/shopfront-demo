/**
 * Searches the catalogue and shows the matching products.
 *
 * ACTIONS:
 *   • searchProductsOnServer   server flow `products/list_products` (timeout 8 s; on any error
 *                              but an abort: explainSearchFailure, which ends the flow)
 *   • showSearchResults        cache: the results; store: the catalogue shows that search
 *
 * @remarks Emitted by `ProductList`. Concurrency `latest`: a newer search aborts the one in
 * flight. An empty text shows the whole catalogue again.
 *
 * @story Browse products #1
 * @actor Visitor
 * @screen Catalogue (/)
 *
 * @tag feature:catalogue
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainSearchFailure } from '@/actions/catalogue/explainSearchFailure';
import { searchProductsOnServer } from '@/actions/catalogue/searchProductsOnServer';
import { showSearchResults } from '@/actions/catalogue/showSearchResults';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'catalogue.search', concurrency: 'latest' }];

export const input = z.object({
  q: z.string().max(100).describe('Search text; empty for the whole catalogue.'),
});

export default [
  withFallback(withTimeout(searchProductsOnServer as Action, { ms: 8000 }), explainSearchFailure as Action, { fallbackOn: isNotAbort }),
  showSearchResults,
];
