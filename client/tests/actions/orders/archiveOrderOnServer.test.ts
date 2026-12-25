import { describe, expect, it } from 'vitest';
import { archiveOrderOnServer } from '@/actions/orders/archiveOrderOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/orders/archiveOrderOnServer', () => {
  it('calls orders/archive_order with the order id as the route id, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { _id: 'o1', archivedAt: '2030-01-10T12:00:00.000Z' };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await archiveOrderOnServer(triggered({ orderId: 'o1' }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('orders/archive_order', { input: { id: 'o1' }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ archived: answer });
    expect(out).toMatchObject({ runId: 'run-1', detail: { orderId: 'o1' } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 404, code: 'HTTP_404', message: 'order not found', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(archiveOrderOnServer(triggered({ orderId: 'o1' }), ports)).rejects.toBe(error);
  });
});
