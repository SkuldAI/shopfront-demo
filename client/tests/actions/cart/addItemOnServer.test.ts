import { describe, expect, it } from 'vitest';
import { addItemOnServer } from '@/actions/cart/addItemOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/cart/addItemOnServer', () => {
  it('calls cart/add_item with the event detail, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { items: [], itemCount: 2, subtotalCents: 2500, currency: 'USD' };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await addItemOnServer(triggered({ productId: 'p1', quantity: 2 }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('cart/add_item', { input: { productId: 'p1', quantity: 2 }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ cart: answer });
    expect(out).toMatchObject({ runId: 'run-1', detail: { productId: 'p1', quantity: 2 } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 409, code: 'HTTP_409', message: 'conflict', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(addItemOnServer(triggered({ productId: 'p1', quantity: 2 }), ports)).rejects.toBe(error);
  });
});
