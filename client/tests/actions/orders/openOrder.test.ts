import { describe, expect, it } from 'vitest';
import { openOrder } from '@/actions/orders/openOrder';
import { fakePorts } from '../../support/fakePorts';

describe('actions/orders/openOrder', () => {
  it('navigates to /orders/o1 and passes the flow data on untouched', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1', detail: { orderId: 'o1' } };

    expect(openOrder(data as never, ports)).toBe(data);
    expect(mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(mocks.nav.go).toHaveBeenCalledWith('/orders/o1');
  });

  it('prefers the id of the order a previous step placed over the event detail', () => {
    const { ports, mocks } = fakePorts();
    openOrder({ orderId: 'o9', detail: {} }, ports);
    expect(mocks.nav.go).toHaveBeenCalledWith('/orders/o9');
  });

  it('escapes the id and refuses to navigate without one', () => {
    const { ports, mocks } = fakePorts();
    openOrder({ orderId: 'a/b' }, ports);
    expect(mocks.nav.go).toHaveBeenCalledWith('/orders/a%2Fb');
    expect(() => openOrder({ detail: {} }, ports)).toThrow('openOrder: no order id on the flow data');
    expect(mocks.nav.go).toHaveBeenCalledTimes(1);
  });
});
