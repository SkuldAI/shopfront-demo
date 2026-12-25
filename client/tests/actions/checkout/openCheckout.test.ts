import { describe, expect, it } from 'vitest';
import { openCheckout } from '@/actions/checkout/openCheckout';
import { fakePorts } from '../../support/fakePorts';

describe('actions/checkout/openCheckout', () => {
  it('navigates to /checkout and passes the flow data on untouched', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1' };

    expect(openCheckout(data as never, ports)).toBe(data);
    expect(mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(mocks.nav.go).toHaveBeenCalledWith('/checkout');
  });
});
