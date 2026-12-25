import { afterEach, describe, expect, it } from 'vitest';
import { startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/catalogue/buy_product', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('takes a signed-in customer to the product', async () => {
    app = startApp({ signedIn: true });
    expect(app.emit('catalogue.buy-product', { productId: 'p1' })).toBe(true);
    await flush();

    expect(app.mocks.nav.go.mock.calls).toEqual([['/products/p1']]);
    expect(app.mocks.toast.show).not.toHaveBeenCalled();
    expect(app.statusOf('catalogue.buy-product')).toMatchObject({ status: 'done', flowId: 'catalogue/buy_product' });
  });

  it('sends a visitor to sign in instead, and stops there', async () => {
    app = startApp();
    app.emit('catalogue.buy-product', { productId: 'p1' });
    await flush();

    expect(app.mocks.nav.go.mock.calls).toEqual([['/login']]);
    expect(app.mocks.toast.show).toHaveBeenCalledWith('auth.signInFirst', 'info');
    expect(app.statusOf('catalogue.buy-product')).toMatchObject({ status: 'done' });
  });

  it('rejects a detail without a product id', async () => {
    app = startApp({ signedIn: true });
    app.emit('catalogue.buy-product', {});
    await flush();
    expect(app.statusOf('catalogue.buy-product')).toMatchObject({ status: 'invalid' });
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
  });
});
