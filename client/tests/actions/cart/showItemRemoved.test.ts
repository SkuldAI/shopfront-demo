import { describe, expect, it } from 'vitest';
import { showItemRemoved } from '@/actions/cart/showItemRemoved';
import { queryKeys } from '@/lib/queryKeys';
import { fakePorts } from '../../support/fakePorts';

describe('actions/cart/showItemRemoved', () => {
  it('refreshes every cached cart (with or without a discount code) and confirms', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1' };

    expect(showItemRemoved(data, ports)).toBe(data);

    expect(mocks.cache.invalidate).toHaveBeenCalledTimes(1);
    expect(mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.cart.all);
    expect(mocks.toast.show).toHaveBeenCalledWith('cart.removed', 'success');
  });
});
