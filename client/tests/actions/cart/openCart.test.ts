import { describe, expect, it } from 'vitest';
import { openCart } from '@/actions/cart/openCart';
import { fakePorts } from '../../support/fakePorts';

describe('actions/cart/openCart', () => {
  it('navigates to /cart and passes the flow data on untouched', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1' };

    expect(openCart(data as never, ports)).toBe(data);
    expect(mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(mocks.nav.go).toHaveBeenCalledWith('/cart');
  });
});
