import { afterEach, describe, expect, it } from 'vitest';
import { startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/checkout/go_to_checkout', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('opens checkout from the cart', async () => {
    app = startApp();
    expect(app.emit('checkout.start', {})).toBe(true);
    await flush();

    expect(app.mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(app.mocks.nav.go).toHaveBeenCalledWith('/checkout');
    expect(app.statusOf('checkout.start')).toMatchObject({ status: 'done', flowId: 'checkout/go_to_checkout', error: null });
    expect(app.names('checkout.start')).toEqual(['running', 'done']);
    // Navigation only: nothing is asked of the server.
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
