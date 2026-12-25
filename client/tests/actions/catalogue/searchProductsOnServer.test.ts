import { describe, expect, it } from 'vitest';
import { searchProductsOnServer } from '@/actions/catalogue/searchProductsOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/catalogue/searchProductsOnServer', () => {
  it('calls products/list_products with the event detail, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { items: [], page: 1, limit: 20, total: 0, pages: 0 };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await searchProductsOnServer(triggered({ q: '  tea ' }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('products/list_products', { input: { q: 'tea' }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ products: answer, query: 'tea' });
    expect(out).toMatchObject({ runId: 'run-1', detail: { q: '  tea ' } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 409, code: 'HTTP_409', message: 'conflict', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(searchProductsOnServer(triggered({ q: '  tea ' }), ports)).rejects.toBe(error);
  });

  it('asks for the whole catalogue when the search text is empty', async () => {
    const { ports, mocks } = fakePorts();
    mocks.server.call.mockResolvedValue({ items: [] });
    const out = await searchProductsOnServer(triggered({ q: '   ' }, 'run-2'), ports);
    expect(mocks.server.call).toHaveBeenCalledWith('products/list_products', { input: {}, signal: undefined, runId: 'run-2' });
    expect(out.query).toBe('');
  });
});
