import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { discountApplied } from '@/lib/storeActions';
import { order } from '@/storybook/fixtures';
import { serverError, startApp } from '../../support/appFlows';
import { deferred, flush } from '../../support/fakePorts';

describe('flows/checkout/place_order', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('places the order with the applied discount code, then opens the new order', async () => {
    app = startApp({ signedIn: true });
    app.fakes.store.dispatch(discountApplied('WELCOME10'));
    app.mocks.server.call.mockResolvedValue({ order: order({ _id: 'o7', status: 'pending' }) });

    expect(app.emit('checkout.place-order', { discountCode: 'WELCOME10' })).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.server.call).toHaveBeenCalledWith('checkout/checkout', expect.objectContaining({ input: { discountCode: 'WELCOME10' }, runId: 'id-1' }));
    expect(app.fakes.state().shopUi.discountCode).toBeNull();
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all], [queryKeys.orders.all]]);
    expect(app.mocks.toast.show.mock.calls).toEqual([['checkout.placed', 'success']]);
    expect(app.mocks.nav.go.mock.calls).toEqual([['/orders/o7']]);
    expect(app.statusOf('checkout.place-order')).toMatchObject({ status: 'done', flowId: 'checkout/place_order', error: null });
  });

  it('places an order without a discount code', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockResolvedValue({ order: order({ _id: 'o8', discount: undefined }) });

    app.emit('checkout.place-order', {});
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledWith('checkout/checkout', expect.objectContaining({ input: {} }));
    expect(app.mocks.nav.go.mock.calls).toEqual([['/orders/o8']]);
  });

  it.each([
    [409, 'HTTP_409', 'checkout.errors.stockChanged'],
    [400, 'HTTP_400', 'checkout.errors.emptyCart'],
    [400, 'discount_expired', 'discount.errors.expired'],
    [400, 'discount_min_subtotal', 'discount.errors.minSubtotal'],
  ])('a %i %s answer says why, refreshes the cart and stays on checkout', async (status, code, key) => {
    app = startApp({ signedIn: true });
    app.fakes.store.dispatch(discountApplied('WELCOME10'));
    app.mocks.server.call.mockRejectedValue(serverError(status, code));

    app.emit('checkout.place-order', { discountCode: 'WELCOME10' });
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([[key, 'error']]);
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all], [queryKeys.orders.all]]);
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
    expect(app.mocks.monitor.captureError).not.toHaveBeenCalled();
    // The code stays applied: the customer decides whether to remove it.
    expect(app.fakes.state().shopUi.discountCode).toBe('WELCOME10');
    expect(app.statusOf('checkout.place-order')).toMatchObject({ status: 'done' });
  });

  it('a server fault is reported and no order is announced', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(502));
    app.emit('checkout.place-order', {});
    await flush();
    expect(app.mocks.toast.show.mock.calls).toEqual([['checkout.errors.failed', 'error']]);
    expect(app.mocks.monitor.captureError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ flow: 'checkout/place_order', code: 'HTTP_502' }));
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
  });

  it('a double click places one order', async () => {
    app = startApp({ signedIn: true });
    const pending = deferred<unknown>();
    app.mocks.server.call.mockImplementation(() => pending.promise);

    app.emit('checkout.place-order', {});
    await flush();
    app.emit('checkout.place-order', {});
    await flush();
    pending.resolve({ order: order() });
    await flush();

    expect(app.names('checkout.place-order')).toEqual(['running', 'dropped', 'done']);
    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.nav.go).toHaveBeenCalledTimes(1);
  });

  it('rejects an empty discount code: no code is sent as no field', async () => {
    app = startApp({ signedIn: true });
    app.emit('checkout.place-order', { discountCode: '  ' });
    await flush();
    expect(app.statusOf('checkout.place-order')).toMatchObject({ status: 'invalid' });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
