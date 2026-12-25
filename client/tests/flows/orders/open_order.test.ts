import { afterEach, describe, expect, it } from 'vitest';
import { startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/orders/open_order', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('opens the order', async () => {
    app = startApp();
    expect(app.emit('orders.open-order', { orderId: 'o1' })).toBe(true);
    await flush();

    expect(app.mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(app.mocks.nav.go).toHaveBeenCalledWith('/orders/o1');
    expect(app.statusOf('orders.open-order')).toMatchObject({ status: 'done', flowId: 'orders/open_order', error: null });
    expect(app.names('orders.open-order')).toEqual(['running', 'done']);
    // Navigation only: nothing is asked of the server.
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });

  it('rejects a detail the organism should never send', async () => {
    app = startApp();
    expect(app.emit('orders.open-order', {})).toBe(true);
    await flush();
    expect(app.statusOf('orders.open-order')).toMatchObject({ status: 'invalid', flowId: 'orders/open_order', error: { code: 'INVALID_DETAIL' } });
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
  });
});
