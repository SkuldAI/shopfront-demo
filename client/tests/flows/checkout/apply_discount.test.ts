import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { discountedCart } from '@/storybook/fixtures';
import { serverError, startApp } from '../../support/appFlows';
import { deferred, flush } from '../../support/fakePorts';

describe('flows/checkout/apply_discount', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('previews the code on the server and shows the discounted totals', async () => {
    app = startApp({ signedIn: true });
    const preview = discountedCart();
    app.mocks.server.call.mockResolvedValue(preview);

    expect(app.emit('checkout.apply-discount', { code: ' welcome10 ' })).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.server.call).toHaveBeenCalledWith('cart/get_cart', expect.objectContaining({ input: { discountCode: 'WELCOME10' } }));
    expect(app.fakes.cached(queryKeys.cart.current('WELCOME10'))).toEqual(preview);
    expect(app.fakes.state().shopUi.discountCode).toBe('WELCOME10');
    expect(app.mocks.toast.show.mock.calls).toEqual([['discount.applied', 'success', { code: 'WELCOME10' }]]);
    expect(app.statusOf('checkout.apply-discount')).toMatchObject({ status: 'done', flowId: 'checkout/apply_discount', error: null });
  });

  it.each([
    ['discount_invalid', 'discount.errors.invalid'],
    ['discount_not_yet_valid', 'discount.errors.notYetValid'],
    ['discount_expired', 'discount.errors.expired'],
    ['discount_exhausted', 'discount.errors.exhausted'],
    ['discount_min_subtotal', 'discount.errors.minSubtotal'],
  ])('a refused code (%s) says why and applies nothing', async (code, key) => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(400, code));

    app.emit('checkout.apply-discount', { code: 'NOPE' });
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([[key, 'error']]);
    expect(app.fakes.state().shopUi.discountCode).toBeNull();
    expect(app.mocks.cache.set).not.toHaveBeenCalled();
    expect(app.mocks.monitor.captureError).not.toHaveBeenCalled();
    expect(app.statusOf('checkout.apply-discount')).toMatchObject({ status: 'done' });
  });

  it('a refused code keeps the one that was already applied', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockResolvedValueOnce(discountedCart()).mockRejectedValueOnce(serverError(400, 'discount_expired'));

    app.emit('checkout.apply-discount', { code: 'WELCOME10' });
    await flush();
    app.emit('checkout.apply-discount', { code: 'OLD' });
    await flush();

    expect(app.fakes.state().shopUi.discountCode).toBe('WELCOME10');
  });

  it('a server fault gets the generic message and is reported', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(500));
    app.emit('checkout.apply-discount', { code: 'WELCOME10' });
    await flush();
    expect(app.mocks.toast.show.mock.calls).toEqual([['discount.errors.failed', 'error']]);
    expect(app.mocks.monitor.captureError).toHaveBeenCalledTimes(1);
  });

  it('the newest code wins while an older preview is in flight', async () => {
    app = startApp({ signedIn: true });
    const first = deferred<unknown>();
    app.mocks.server.call.mockImplementationOnce(() => first.promise).mockResolvedValueOnce(discountedCart({ discount: { code: 'SPRING5', amountCents: 170 } }));

    app.emit('checkout.apply-discount', { code: 'WELCOME10' });
    await flush();
    app.emit('checkout.apply-discount', { code: 'SPRING5' });
    await flush();
    first.resolve(discountedCart());
    await flush();

    expect(app.names('checkout.apply-discount')).toEqual(['running', 'cancelled', 'running', 'done']);
    expect(app.fakes.state().shopUi.discountCode).toBe('SPRING5');
    expect(app.fakes.cached(queryKeys.cart.current('WELCOME10'))).toBeUndefined();
  });

  it.each([['   '], ['X'.repeat(33)]])('rejects the code %j before any server call', async (code) => {
    app = startApp({ signedIn: true });
    app.emit('checkout.apply-discount', { code });
    await flush();
    expect(app.statusOf('checkout.apply-discount')).toMatchObject({ status: 'invalid' });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
