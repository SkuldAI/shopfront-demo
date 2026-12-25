/** The server port with a fake request function: no network, no Firebase, plain Node. */
import { describe, expect, it, vi } from 'vitest';
import { serverRoutes } from '@/infra/contracts.gen';
import { createServerPort, fillPath, type ServerRequestInit } from '@/infra/serverPort';
import { ServerFlowError } from '@/lib/serverFlowError';
import { abortError } from '../support/fakePorts';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ok = (result: unknown, status = 200) => json(status, { result, success: true });

function build(handler: (path: string, init: ServerRequestInit) => Response | Promise<Response>) {
  const request = vi.fn(async (path: string, init: ServerRequestInit) => handler(path, init));
  const server = createServerPort({ request, routes: serverRoutes });
  return { server, request };
}

const CART = { items: [], itemCount: 0, subtotalCents: 0, currency: 'USD' };

describe('server.call', () => {
  it('maps the flow id to method + path through the contract and unwraps the envelope', async () => {
    const { server, request } = build(() => ok(CART, 201));
    const input = { productId: 'p1', quantity: 2 };

    await expect(server.call('cart/add_item', { input })).resolves.toEqual(CART);
    expect(request).toHaveBeenCalledWith('cart/items', { method: 'POST', headers: {}, signal: undefined, query: undefined, body: input });
  });

  it('sends Idempotency-Key and X-Flow-Trace, and passes the signal on', async () => {
    const { server, request } = build(() => ok({}));
    const { signal } = new AbortController();

    await server.call('cart/add_item', { input: { productId: 'p1' }, idempotencyKey: 'key-1', runId: 'run-9', signal });

    const init = request.mock.calls[0]![1];
    expect(init.headers).toEqual({ 'Idempotency-Key': 'key-1', 'X-Flow-Trace': 'run-9' });
    expect(init.signal).toBe(signal);
  });

  it('fills :params from the input; the rest is the body (writes) or the query (reads)', async () => {
    const { server, request } = build(() => ok({}));

    await server.call('cart/remove_item', { input: { productId: 'p 1/x' } });
    expect(request.mock.calls[0]).toEqual(['cart/items/p%201%2Fx', expect.objectContaining({ method: 'DELETE', body: undefined, query: undefined })]);

    await server.call('orders/get_order', { input: { id: 'o1' } });
    expect(request.mock.calls[1]).toEqual(['orders/o1', expect.objectContaining({ method: 'GET', body: undefined, query: undefined })]);

    await server.call('products/list_products', { input: { page: 2, category: 'tea' } });
    expect(request.mock.calls[2]).toEqual(['products', expect.objectContaining({ method: 'GET', query: { page: 2, category: 'tea' }, body: undefined })]);

    // A write with a route parameter (no shop flow has one yet): the parameter leaves the body.
    const routes = { 'orders/update_order': { method: 'PUT', path: 'orders/:id' } } as never;
    const local = createServerPort({ request, routes });
    await local.call('orders/update_order' as never, { input: { id: 'o1', instructions: 'ring twice' } as never });
    expect(request.mock.calls[3]).toEqual(['orders/o1', expect.objectContaining({ method: 'PUT', body: { instructions: 'ring twice' }, query: undefined })]);

    expect(fillPath('a/:id/b/:other', { id: 1, other: 'x', keep: true })).toEqual({ path: 'a/1/b/x', rest: { keep: true } });
  });

  it('throws ServerFlowError { status, code, message, retriable } for a non-2xx answer', async () => {
    const conflict = build(() => json(422, { result: 'key reused', code: 'EIDEMPOTENCY_CONFLICT', success: false }));
    const error = await conflict.server.call('cart/add_item', { input: { productId: 'p1' } }).catch((e) => e);
    expect(error).toBeInstanceOf(ServerFlowError);
    expect(error).toMatchObject({ status: 422, code: 'EIDEMPOTENCY_CONFLICT', message: 'key reused', retriable: false });

    const down = build(() => new Response('"Internal server error"', { status: 500 }));
    await expect(down.server.call('products/list_products', { input: {} })).rejects.toMatchObject({ status: 500, code: 'HTTP_500', message: 'Internal server error', retriable: true });
  });

  it('turns a network failure into a retriable ServerFlowError, but lets an abort through untouched', async () => {
    const offline = build(() => { throw new TypeError('Failed to fetch'); });
    await expect(offline.server.call('products/list_products', { input: {} })).rejects.toMatchObject({ status: 0, code: 'NETWORK', retriable: true });

    const controller = new AbortController();
    const aborted = build(() => { controller.abort(abortError('left the page')); throw new DOMException('aborted', 'AbortError'); });
    const error = await aborted.server.call('products/list_products', { input: {}, signal: controller.signal }).catch((e) => e);
    expect(error).toMatchObject({ name: 'AbortError', message: 'left the page' });
    expect(error).not.toBeInstanceOf(ServerFlowError);
  });

  it('does not send anything when the signal is already aborted, or a route parameter is missing, or the flow is unknown', async () => {
    const { server, request } = build(() => ok({}));
    const controller = new AbortController();
    controller.abort(abortError());

    await expect(server.call('products/list_products', { input: {}, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    await expect(server.call('orders/get_order', { input: {} as never })).rejects.toMatchObject({ code: 'MISSING_PARAM', retriable: false });
    await expect(server.call('nope/missing' as never, { input: {} as never })).rejects.toMatchObject({ code: 'UNKNOWN_FLOW' });
    expect(request).not.toHaveBeenCalled();
  });
});
