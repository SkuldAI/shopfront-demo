import { describe, expect, it } from 'vitest';
import { previewDiscountOnServer } from '@/actions/cart/previewDiscountOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/cart/previewDiscountOnServer', () => {
  it('calls cart/get_cart with the event detail, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { items: [], itemCount: 3, subtotalCents: 3400, currency: 'USD', discount: { code: 'WELCOME10', amountCents: 340 }, discountedSubtotalCents: 3060 };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await previewDiscountOnServer(triggered({ code: '  welcome10 ' }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('cart/get_cart', { input: { discountCode: 'WELCOME10' }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ cart: answer, discountCode: 'WELCOME10' });
    expect(out).toMatchObject({ runId: 'run-1', detail: { code: '  welcome10 ' } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 409, code: 'HTTP_409', message: 'conflict', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(previewDiscountOnServer(triggered({ code: '  welcome10 ' }), ports)).rejects.toBe(error);
  });

  it('sends the code trimmed and in upper case, the form the server stores', async () => {
    const { ports, mocks } = fakePorts();
    mocks.server.call.mockResolvedValue({});
    const out = await previewDiscountOnServer(triggered({ code: 'spring-5' }, 'run-2'), ports);
    expect(mocks.server.call.mock.calls[0]![1]).toMatchObject({ input: { discountCode: 'SPRING-5' } });
    expect(out.discountCode).toBe('SPRING-5');
  });
});
