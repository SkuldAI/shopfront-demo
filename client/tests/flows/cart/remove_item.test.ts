import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { cart } from '@/storybook/fixtures';
import { serverError, startApp } from '../../support/appFlows';
import { deferred, flush } from '../../support/fakePorts';

describe('flows/cart/remove_item', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('removes the line on the server, refreshes the cart and confirms', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockResolvedValue(cart());

    expect(app.emit('cart.remove-item', { productId: 'p1' })).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledWith('cart/remove_item', expect.objectContaining({ input: { productId: 'p1' } }));
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all]]);
    expect(app.mocks.toast.show.mock.calls).toEqual([['cart.removed', 'success']]);
    expect(app.statusOf('cart.remove-item')).toMatchObject({ status: 'done', flowId: 'cart/remove_item' });
  });

  it('two lines removed quickly are both removed, one after the other', async () => {
    app = startApp({ signedIn: true });
    const first = deferred<unknown>();
    app.mocks.server.call.mockImplementationOnce(() => first.promise).mockResolvedValueOnce(cart());

    app.emit('cart.remove-item', { productId: 'p1' });
    app.emit('cart.remove-item', { productId: 'p3' });
    await flush();
    expect(app.mocks.server.call).toHaveBeenCalledTimes(1); // the second waits its turn

    first.resolve(cart());
    await flush();
    expect(app.mocks.server.call.mock.calls.map(([, options]) => (options as { input: unknown }).input)).toEqual([{ productId: 'p1' }, { productId: 'p3' }]);
    expect(app.mocks.toast.show).toHaveBeenCalledTimes(2);
  });

  it('a line that is already gone says so and refreshes the cart', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(404));

    app.emit('cart.remove-item', { productId: 'p1' });
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([['cart.errors.notFound', 'error']]);
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all]]);
    expect(app.mocks.monitor.captureError).not.toHaveBeenCalled();
  });

  it('rejects a detail without a product id', async () => {
    app = startApp({ signedIn: true });
    app.emit('cart.remove-item', {});
    await flush();
    expect(app.statusOf('cart.remove-item')).toMatchObject({ status: 'invalid' });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
