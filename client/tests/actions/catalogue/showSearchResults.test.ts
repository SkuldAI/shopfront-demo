import { describe, expect, it } from 'vitest';
import { showSearchResults } from '@/actions/catalogue/showSearchResults';
import { queryKeys } from '@/lib/queryKeys';
import { productPage } from '@/storybook/fixtures';
import { fakePorts } from '../../support/fakePorts';

describe('actions/catalogue/showSearchResults', () => {
  it('puts the page under the key the catalogue reads for that query, then points the catalogue at it', () => {
    const fakes = fakePorts();
    const products = productPage();
    const data = { query: 'tea', products };

    expect(showSearchResults(data, fakes.ports)).toBe(data);

    expect(fakes.cached(queryKeys.products.list('tea'))).toEqual(products);
    expect(fakes.state().shopUi.catalogueQuery).toBe('tea');
  });

  it('an empty query is the whole catalogue', () => {
    const fakes = fakePorts();
    fakes.store.dispatch({ type: 'shopUi/catalogueSearched', payload: 'tea' });
    showSearchResults({ query: '', products: productPage([]) }, fakes.ports);
    expect(fakes.cached(queryKeys.products.list(''))).toMatchObject({ items: [] });
    expect(fakes.state().shopUi.catalogueQuery).toBe('');
  });
});
