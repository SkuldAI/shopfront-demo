import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { discountApplied } from '@/lib/storeActions';
import { startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/cart/remove_discount', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('forgets the applied code and refreshes the cart, without a server call of its own', async () => {
    app = startApp({ signedIn: true });
    app.fakes.store.dispatch(discountApplied('WELCOME10'));

    expect(app.emit('cart.remove-discount', {})).toBe(true);
    await flush();

    expect(app.fakes.state().shopUi.discountCode).toBeNull();
    expect(app.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all]]);
    expect(app.mocks.toast.show.mock.calls).toEqual([['discount.removed', 'info']]);
    expect(app.mocks.server.call).not.toHaveBeenCalled();
    expect(app.statusOf('cart.remove-discount')).toMatchObject({ status: 'done', flowId: 'cart/remove_discount' });
  });
});
