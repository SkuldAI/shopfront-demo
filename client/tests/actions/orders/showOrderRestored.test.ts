import { describe, expect, it } from 'vitest';
import { showOrderRestored } from '@/actions/orders/showOrderRestored';
import { queryKeys } from '@/lib/queryKeys';
import { fakePorts } from '../../support/fakePorts';

describe('actions/orders/showOrderRestored', () => {
  it('refreshes every cached orders query (both lists and the order) and confirms', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1' };

    expect(showOrderRestored(data, ports)).toBe(data);

    expect(mocks.cache.invalidate).toHaveBeenCalledTimes(1);
    expect(mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.orders.all);
    expect(mocks.toast.show).toHaveBeenCalledTimes(1);
    expect(mocks.toast.show).toHaveBeenCalledWith('orders.restored', 'success');
  });
});
