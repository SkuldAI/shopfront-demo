import { describe, expect, it } from 'vitest';
import { showOrderArchived } from '@/actions/orders/showOrderArchived';
import { queryKeys } from '@/lib/queryKeys';
import { fakePorts } from '../../support/fakePorts';

describe('actions/orders/showOrderArchived', () => {
  it('refreshes every cached orders query (both lists and the order) and confirms', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1' };

    expect(showOrderArchived(data, ports)).toBe(data);

    expect(mocks.cache.invalidate).toHaveBeenCalledTimes(1);
    expect(mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.orders.all);
    expect(mocks.toast.show).toHaveBeenCalledTimes(1);
    expect(mocks.toast.show).toHaveBeenCalledWith('orders.archived', 'success');
  });
});
