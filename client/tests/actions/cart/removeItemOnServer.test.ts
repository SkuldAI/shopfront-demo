import { describe, expect, it } from 'vitest';
import { removeItemOnServer } from '@/actions/cart/removeItemOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/cart/removeItemOnServer', () => {
  it('calls cart/remove_item with the event detail, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { items: [], itemCount: 0, subtotalCents: 0, currency: 'USD' };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await removeItemOnServer(triggered({ productId: 'p1' }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('cart/remove_item', { input: { productId: 'p1' }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ cart: answer });
    expect(out).toMatchObject({ runId: 'run-1', detail: { productId: 'p1' } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 409, code: 'HTTP_409', message: 'conflict', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(removeItemOnServer(triggered({ productId: 'p1' }), ports)).rejects.toBe(error);
  });
});
