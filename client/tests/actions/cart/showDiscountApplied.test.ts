import { describe, expect, it } from 'vitest';
import { showDiscountApplied } from '@/actions/cart/showDiscountApplied';
import { queryKeys } from '@/lib/queryKeys';
import { discountedCart } from '@/storybook/fixtures';
import { fakePorts } from '../../support/fakePorts';

describe('actions/cart/showDiscountApplied', () => {
  it('caches the previewed cart under its code, remembers the code and confirms it', () => {
    const fakes = fakePorts();
    const cart = discountedCart();
    const data = { discountCode: 'WELCOME10', cart };

    expect(showDiscountApplied(data, fakes.ports)).toBe(data);

    expect(fakes.cached(queryKeys.cart.current('WELCOME10'))).toEqual(cart);
    expect(fakes.cached(queryKeys.cart.current(null))).toBeUndefined();
    expect(fakes.state().shopUi.discountCode).toBe('WELCOME10');
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('discount.applied', 'success', { code: 'WELCOME10' });
  });
});
