import { afterEach, describe, expect, it } from 'vitest';
import { startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/catalogue/open_product', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('opens the product page, signed in or not', async () => {
    app = startApp();
    expect(app.emit('catalogue.open-product', { productId: 'p1' })).toBe(true);
    await flush();

    expect(app.mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(app.mocks.nav.go).toHaveBeenCalledWith('/products/p1');
    expect(app.statusOf('catalogue.open-product')).toMatchObject({ status: 'done', flowId: 'catalogue/open_product', error: null });
    expect(app.names('catalogue.open-product')).toEqual(['running', 'done']);
    // Navigation only: nothing is asked of the server.
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });

  it('rejects a detail the organism should never send', async () => {
    app = startApp();
    expect(app.emit('catalogue.open-product', { productId: '' })).toBe(true);
    await flush();
    expect(app.statusOf('catalogue.open-product')).toMatchObject({ status: 'invalid', flowId: 'catalogue/open_product', error: { code: 'INVALID_DETAIL' } });
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
  });
});
