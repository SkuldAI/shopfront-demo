import { afterEach, describe, expect, it } from 'vitest';
import { startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/cart/view_cart', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('opens the cart', async () => {
    app = startApp();
    expect(app.emit('cart.view', {})).toBe(true);
    await flush();

    expect(app.mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(app.mocks.nav.go).toHaveBeenCalledWith('/cart');
    expect(app.statusOf('cart.view')).toMatchObject({ status: 'done', flowId: 'cart/view_cart', error: null });
    expect(app.names('cart.view')).toEqual(['running', 'done']);
    // Navigation only: nothing is asked of the server.
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
