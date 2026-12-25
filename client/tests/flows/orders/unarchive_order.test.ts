import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { serverError, startApp } from '../../support/appFlows';
import { abortError, flush } from '../../support/fakePorts';

describe('flows/orders/unarchive_order', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('restores the order on the server, reads the orders again and confirms', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockResolvedValue({ _id: 'o1', archivedAt: null });

    expect(app.emit('orders.unarchive-order', { orderId: 'o1' })).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.server.call).toHaveBeenCalledWith('orders/unarchive_order', expect.objectContaining({ input: { id: 'o1' } }));
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.orders.all]]);
    expect(app.mocks.toast.show.mock.calls).toEqual([['orders.restored', 'success']]);
    expect(app.statusOf('orders.unarchive-order')).toMatchObject({ status: 'done', flowId: 'orders/unarchive_order', error: null });
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
  });

  it('an order that is not the customer\'s says so and reads the orders again', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(404));

    app.emit('orders.unarchive-order', { orderId: 'o1' });
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([['orders.errors.notFound', 'error']]);
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.orders.all]]);
    expect(app.mocks.monitor.captureError).not.toHaveBeenCalled();
  });

  it('an abort is not a failure: nothing is explained and nothing is confirmed', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(abortError());

    app.emit('orders.unarchive-order', { orderId: 'o1' });
    await flush();

    expect(app.mocks.toast.show).not.toHaveBeenCalled();
    expect(app.mocks.cache.invalidate).not.toHaveBeenCalled();
  });

  it('rejects a detail without an order id', async () => {
    app = startApp({ signedIn: true });
    app.emit('orders.unarchive-order', { orderId: '' });
    await flush();
    expect(app.statusOf('orders.unarchive-order')).toMatchObject({ status: 'invalid', flowId: 'orders/unarchive_order' });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
