import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { cart } from '@/storybook/fixtures';
import { serverError, startApp } from '../../support/appFlows';
import { deferred, flush } from '../../support/fakePorts';

const DETAIL = { productId: 'p1', quantity: 2 };

describe('flows/cart/add_item', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('adds the product on the server, refreshes the cart and confirms', async () => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockResolvedValue(cart());

    expect(app.emit('cart.add-item', DETAIL)).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.server.call).toHaveBeenCalledWith('cart/add_item', expect.objectContaining({ input: DETAIL, runId: 'id-1' }));
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all]]);
    expect(app.mocks.toast.show.mock.calls).toEqual([['cart.added', 'success']]);
    expect(app.statusOf('cart.add-item')).toMatchObject({ status: 'done', flowId: 'cart/add_item', error: null });
  });

  it('a visitor is sent to sign in and nothing is added', async () => {
    app = startApp();
    app.emit('cart.add-item', DETAIL);
    await flush();

    expect(app.mocks.server.call).not.toHaveBeenCalled();
    expect(app.mocks.nav.go.mock.calls).toEqual([['/login']]);
    expect(app.mocks.toast.show.mock.calls).toEqual([['auth.signInFirst', 'info']]);
  });

  it.each([
    [409, 'cart.errors.outOfStock'],
    [400, 'cart.errors.limit'],
    [500, 'cart.errors.failed'],
  ])('a %i answer explains itself (%s) and does not claim the item was added', async (status, key) => {
    app = startApp({ signedIn: true });
    app.mocks.server.call.mockRejectedValue(serverError(status));

    app.emit('cart.add-item', DETAIL);
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([[key, 'error']]);
    expect(app.mocks.monitor.captureError).toHaveBeenCalledTimes(status === 500 ? 1 : 0);
    expect(app.statusOf('cart.add-item')).toMatchObject({ status: 'done' });
  });

  it('a double click adds once', async () => {
    app = startApp({ signedIn: true });
    const pending = deferred<unknown>();
    app.mocks.server.call.mockImplementation(() => pending.promise);

    app.emit('cart.add-item', DETAIL);
    await flush();
    app.emit('cart.add-item', DETAIL);
    await flush();
    pending.resolve(cart());
    await flush();

    expect(app.names('cart.add-item')).toEqual(['running', 'dropped', 'done']);
    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
  });

  it.each([[0], [21], [1.5]])('rejects a quantity of %d before any server call', async (quantity) => {
    app = startApp({ signedIn: true });
    app.emit('cart.add-item', { productId: 'p1', quantity });
    await flush();
    expect(app.statusOf('cart.add-item')).toMatchObject({ status: 'invalid' });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
