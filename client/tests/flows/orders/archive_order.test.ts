import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { serverError, startApp } from '../../support/appFlows';
import { abortError, deferred, flush } from '../../support/fakePorts';

const ARCHIVED = { _id: 'o1', archivedAt: '2030-01-10T12:00:00.000Z' };

describe('flows/orders/archive_order', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('archives the order on the server, reads the orders again and confirms', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockResolvedValue(ARCHIVED);

    expect(app.emit('orders.archive-order', { orderId: 'o1' })).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.server.call).toHaveBeenCalledWith('orders/archive_order', expect.objectContaining({ input: { id: 'o1' } }));
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.orders.all]]);
    expect(app.mocks.toast.show.mock.calls).toEqual([['orders.archived', 'success']]);
    expect(app.statusOf('orders.archive-order')).toMatchObject({ status: 'done', flowId: 'orders/archive_order', error: null });
    // The customer stays where they are: the list or the order page shows the change.
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
  });

  it('two orders archived quickly are both archived, one after the other', async () => {
    app = startApp({ signedIn: true });
    const first = deferred<unknown>();
    app.mocks.server.call.mockImplementationOnce(() => first.promise).mockResolvedValueOnce({ ...ARCHIVED, _id: 'o2' });

    app.emit('orders.archive-order', { orderId: 'o1' });
    app.emit('orders.archive-order', { orderId: 'o2' });
    await flush();
    expect(app.mocks.server.call).toHaveBeenCalledTimes(1); // the second waits its turn

    first.resolve(ARCHIVED);
    await flush();
    expect(app.mocks.server.call.mock.calls.map(([, options]) => (options as { input: unknown }).input)).toEqual([{ id: 'o1' }, { id: 'o2' }]);
    expect(app.mocks.toast.show).toHaveBeenCalledTimes(2);
  });

  it('an order that is not the customer\'s says so, reads the orders again and reports no fault', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(404));

    app.emit('orders.archive-order', { orderId: 'o1' });
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([['orders.errors.notFound', 'error']]);
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.orders.all]]);
    expect(app.mocks.monitor.captureError).not.toHaveBeenCalled();
    expect(app.statusOf('orders.archive-order')).toMatchObject({ status: 'done' });
  });

  it('a server fault gets the generic message and is reported; the write is not sent again', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(503));

    app.emit('orders.archive-order', { orderId: 'o1' });
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.toast.show.mock.calls).toEqual([['orders.errors.failed', 'error']]);
    expect(app.mocks.monitor.captureError).toHaveBeenCalledTimes(1);
  });

  it('an abort is not a failure: nothing is explained and nothing is confirmed', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(abortError());

    app.emit('orders.archive-order', { orderId: 'o1' });
    await flush();

    expect(app.mocks.toast.show).not.toHaveBeenCalled();
    expect(app.mocks.cache.invalidate).not.toHaveBeenCalled();
  });

  it('rejects a detail without an order id', async () => {
    app = startApp({ signedIn: true });
    app.emit('orders.archive-order', {});
    await flush();
    expect(app.statusOf('orders.archive-order')).toMatchObject({ status: 'invalid', flowId: 'orders/archive_order' });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
