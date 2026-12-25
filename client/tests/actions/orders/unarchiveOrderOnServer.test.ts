import { describe, expect, it } from 'vitest';
import { unarchiveOrderOnServer } from '@/actions/orders/unarchiveOrderOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/orders/unarchiveOrderOnServer', () => {
  it('calls orders/unarchive_order with the order id as the route id, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { _id: 'o1', archivedAt: null };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await unarchiveOrderOnServer(triggered({ orderId: 'o1' }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('orders/unarchive_order', { input: { id: 'o1' }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ restored: answer });
    expect(out).toMatchObject({ runId: 'run-1', detail: { orderId: 'o1' } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 404, code: 'HTTP_404', message: 'order not found', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(unarchiveOrderOnServer(triggered({ orderId: 'o1' }), ports)).rejects.toBe(error);
  });
});
