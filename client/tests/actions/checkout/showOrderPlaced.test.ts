import { describe, expect, it } from 'vitest';
import { showOrderPlaced } from '@/actions/checkout/showOrderPlaced';
import { queryKeys } from '@/lib/queryKeys';
import { discountApplied } from '@/lib/storeActions';
import { fakePorts } from '../../support/fakePorts';

describe('actions/checkout/showOrderPlaced', () => {
  it('forgets the spent discount code, refreshes the cart and the orders, and confirms', () => {
    const fakes = fakePorts();
    fakes.store.dispatch(discountApplied('WELCOME10'));
    const data = { orderId: 'o1' };

    expect(showOrderPlaced(data, fakes.ports)).toBe(data);

    expect(fakes.state().shopUi.discountCode).toBeNull();
    expect(fakes.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all], [queryKeys.orders.all]]);
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('checkout.placed', 'success');
  });
});
