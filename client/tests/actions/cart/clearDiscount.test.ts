import { describe, expect, it } from 'vitest';
import { clearDiscount } from '@/actions/cart/clearDiscount';
import { queryKeys } from '@/lib/queryKeys';
import { discountApplied } from '@/lib/storeActions';
import { fakePorts } from '../../support/fakePorts';

describe('actions/cart/clearDiscount', () => {
  it('forgets the code, refreshes the cart and says so', () => {
    const fakes = fakePorts();
    fakes.store.dispatch(discountApplied('WELCOME10'));
    const data = { runId: 'run-1' };

    expect(clearDiscount(data, fakes.ports)).toBe(data);

    expect(fakes.state().shopUi.discountCode).toBeNull();
    expect(fakes.mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.cart.all);
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('discount.removed', 'info');
  });
});
