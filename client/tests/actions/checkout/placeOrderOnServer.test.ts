import { describe, expect, it } from 'vitest';
import { placeOrderOnServer } from '@/actions/checkout/placeOrderOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/checkout/placeOrderOnServer', () => {
  it('calls checkout/checkout with the event detail, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { order: { _id: 'o1', status: 'pending', totalCents: 3832 } };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await placeOrderOnServer(triggered({ discountCode: 'WELCOME10' }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('checkout/checkout', { input: { discountCode: 'WELCOME10' }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ order: answer.order, orderId: 'o1' });
    expect(out).toMatchObject({ runId: 'run-1', detail: { discountCode: 'WELCOME10' } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 409, code: 'HTTP_409', message: 'conflict', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(placeOrderOnServer(triggered({ discountCode: 'WELCOME10' }), ports)).rejects.toBe(error);
  });

  it('sends no discount code when none is applied', async () => {
    const { ports, mocks } = fakePorts();
    mocks.server.call.mockResolvedValue({ order: { _id: 'o2' } });
    const out = await placeOrderOnServer(triggered({}, 'run-2'), ports);
    expect(mocks.server.call).toHaveBeenCalledWith('checkout/checkout', { input: {}, signal: undefined, runId: 'run-2' });
    expect(out.orderId).toBe('o2');
  });
});
