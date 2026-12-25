/**
 * The dom trigger wiring (triggers/dom.ts): status → store, route scoping, concurrency, stop.
 * The flows that run here are the fixtures of tests/support/fixtureFlows.ts (`cart/add_item`,
 * `cart/show_added`): two small flows, one route-scoped command and the fact it announces. The
 * app's own flows are covered one by one in tests/flows.
 */
import { describe, expect, it, vi } from 'vitest';
import { ROUTE_SCOPED, scopeFlows, startDomTrigger } from '@/triggers/dom';
import flowsReducer, { flowStatusChanged, selectFlowStatus } from '@/store/slices/flowsSlice';
import { deferred, fakePorts, flush } from '../support/fakePorts';
import { fixtureFlowModules } from '../support/fixtureFlows';
import { flowModules, startRuntime } from '../support/runtime';

describe('flows registration', () => {
  it('registers every flow file under its path, with structured cloning between actions', async () => {
    const fakes = fakePorts();
    const { runtime } = startRuntime(fakes);
    // The app's own flows: eighteen files, none of them route-scoped.
    expect(Object.keys(flowModules).map((key) => key.replace('/src/flows/', '').replace('.ts', '')).sort()).toEqual([
      'auth/sign_in', 'auth/sign_out', 'auth/sign_up',
      'cart/add_item', 'cart/apply_discount', 'cart/remove_discount', 'cart/remove_item', 'cart/view_cart',
      'catalogue/buy_product', 'catalogue/continue_shopping', 'catalogue/open_product', 'catalogue/search',
      'checkout/apply_discount', 'checkout/go_to_checkout', 'checkout/place_order',
      'orders/archive_order', 'orders/open_order', 'orders/unarchive_order',
    ]);
    expect(ROUTE_SCOPED).toEqual([]);

    // A flow file is registered under its path below `base`.
    await expect(runtime.flows.execute('cart/show_added', { detail: { productId: 'p1' } } as never, {})).resolves.toMatchObject({ detail: { productId: 'p1' } });
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('cart.added', 'success', { productId: 'p1' });

    // `undefined` survives structuredClone (JSON would drop the key).
    runtime.flows.register('probe', [(d: object) => ({ ...d, kept: undefined, at: new Date(0) }), (d: object) => ({ keys: Object.keys(d), isDate: (d as { at: unknown }).at instanceof Date })]);
    await expect(runtime.flows.execute('probe', {}, {})).resolves.toMatchObject({ keys: expect.arrayContaining(['kept', 'at']), isDate: true });
  });

  it('starts with the real glob too: the app\'s flows listen without a route scope, and an unknown event is nobody\'s', async () => {
    const fakes = fakePorts();
    const target = new EventTarget();
    const runtime = startDomTrigger({ ports: fakes.ports, modules: flowModules, base: '/src/flows', target });
    const handled = (event: string, detail: unknown) => !target.dispatchEvent(new CustomEvent(`flows:${event}`, { detail, cancelable: true }));

    expect(handled('cart.view', {})).toBe(true);
    expect(handled('cart.item-added', { productId: 'p1' })).toBe(false); // a fixture event: no app flow listens
    await flush();
    expect(fakes.mocks.nav.go).toHaveBeenCalledWith('/cart');
    expect(fakes.state().flows.byEvent['cart.view']).toMatchObject({ status: 'done', flowId: 'cart/view_cart' });
    runtime.stop();
    expect(handled('cart.view', {})).toBe(false);
  });

  it('freezes the ports: an action cannot replace one', () => {
    const fakes = fakePorts();
    startRuntime(fakes);
    expect(Object.isFrozen(fakes.ports)).toBe(true);
    expect(() => { (fakes.ports as { toast: unknown }).toast = null; }).toThrow(TypeError);
  });
});

const DETAIL = { productId: 'p1', quantity: 1 };

/** A flow outside every route scope, registered by hand: it listens from start to stop. */
function addGlobalFlow(t: ReturnType<typeof startRuntime>, action: (data: object) => unknown = (data) => data) {
  t.runtime.flows.register('app/ping', [action as never]);
  t.runtime.trigger.register('app/ping', [{ type: 'dom', event: 'app.ping', concurrency: 'drop' }]);
  return (detail: unknown = {}) => t.emit('app.ping', detail);
}

describe('route scoping', () => {
  it('cart/* flows listen only while a scope is held; a flow outside the scoped prefixes always does', async () => {
    const fakes = fakePorts();
    const t = startRuntime(fakes, { scope: false });
    const ping = addGlobalFlow(t);

    expect(t.emit('cart.add-item', DETAIL)).toBe(false);
    expect(t.emit('cart.item-added', { productId: 'p1' })).toBe(false);
    expect(ping()).toBe(true);
    await flush();
    expect(fakes.mocks.server.call).not.toHaveBeenCalled();

    const release = t.runtime.trigger.scope('cart/');
    expect(t.emit('cart.item-added', { productId: '' })).toBe(true); // handled (and rejected as invalid)
    release();
    expect(t.emit('cart.item-added', { productId: '' })).toBe(false);
    expect(ping()).toBe(true);
  });

  it('counts holders (StrictMode mounts twice) and releasing twice is harmless', () => {
    const fakes = fakePorts();
    const t = startRuntime(fakes, { scope: false });
    const first = scopeFlows('cart/');
    const second = scopeFlows('cart/');

    first();
    first();
    expect(t.emit('cart.item-added', { productId: '' })).toBe(true);
    second();
    expect(t.emit('cart.item-added', { productId: '' })).toBe(false);

    // Mount again after a full release.
    const third = scopeFlows('cart/');
    expect(t.emit('cart.item-added', { productId: '' })).toBe(true);
    third();
  });
});

describe('status → store', () => {
  it('writes { status, runId, flowId, error } per event; an error is serialized and reported', async () => {
    const fakes = fakePorts();
    const t = startRuntime(fakes);
    // The runId comes from the ids port first; the next id (assignIdempotencyKey) fails.
    fakes.mocks.ids.uuid.mockImplementationOnce(() => 'id-1').mockImplementationOnce(() => { throw Object.assign(new Error('no entropy'), { code: 'E_IDS' }); });

    t.emit('cart.add-item', DETAIL);
    await flush();

    expect(t.statusOf('cart.add-item')).toEqual({
      status: 'error', runId: 'id-1', flowId: 'cart/add_item', error: { name: 'Error', message: 'no entropy', code: 'E_IDS' },
    });
    expect(fakes.mocks.monitor.captureError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ status: 'error', flowId: 'cart/add_item' }));
    expect(selectFlowStatus({ flows: fakes.state().flows }, 'cart.item-added')).toBeUndefined();
  });

  it('a detail that fails the flow\'s `input` is `invalid`: reported, and no action runs', async () => {
    const fakes = fakePorts();
    const t = startRuntime(fakes);

    expect(t.emit('cart.add-item', { productId: '', quantity: 0 })).toBe(true);
    await flush();

    expect(t.statusOf('cart.add-item')).toMatchObject({ status: 'invalid', flowId: 'cart/add_item', error: { name: 'ValidationError', code: 'INVALID_DETAIL' } });
    expect(fakes.mocks.monitor.captureError).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: 'invalid', event: 'cart.add-item' }));
    expect(fakes.mocks.server.call).not.toHaveBeenCalled();
  });

  it('a command runs to `done`, and the fact it announces starts the flow that reacts to it', async () => {
    const fakes = fakePorts();
    const t = startRuntime(fakes);
    const answer = deferred<object>();
    fakes.mocks.server.call.mockReturnValue(answer.promise);

    t.emit('cart.add-item', DETAIL);
    await flush();
    expect(t.statusOf('cart.add-item')).toMatchObject({ status: 'running', runId: 'id-1' });
    // `drop`: a second command while the first runs is dropped, and the store keeps `running`.
    t.emit('cart.add-item', DETAIL);
    await flush();
    expect(t.names('cart.add-item')).toEqual(['running', 'dropped']);
    expect(t.statusOf('cart.add-item')).toMatchObject({ status: 'running', runId: 'id-1' });

    answer.resolve({ items: [] });
    await flush();

    expect(fakes.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(fakes.mocks.server.call).toHaveBeenCalledWith('cart/add_item', expect.objectContaining({ input: DETAIL, idempotencyKey: 'id-2', runId: 'id-1' }));
    expect(t.statusOf('cart.add-item')).toMatchObject({ status: 'done', error: null });
    expect(t.names('cart.item-added')).toEqual(['running', 'done']);
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('cart.added', 'success', { productId: 'p1' });
  });

  it('the slice ignores `dropped`, so a double click cannot hide a running flow', () => {
    const running = flowsReducer(undefined, flowStatusChanged({ event: 'a.b', flowId: 'f', status: 'running', runId: 'r1', error: null }));
    const after = flowsReducer(running, flowStatusChanged({ event: 'a.b', flowId: 'f', status: 'dropped', runId: 'r2', error: null }));
    expect(after.byEvent['a.b']).toEqual({ status: 'running', runId: 'r1', flowId: 'f', error: null });
  });
});

describe('concurrency: latest', () => {
  it('a newer fact aborts the run of the older one (cart/show_added)', async () => {
    const fakes = fakePorts();
    const t = startRuntime(fakes);

    // Two facts in the same tick: the first run has started but not finished when the second arrives.
    t.emit('cart.item-added', { productId: 'p1' });
    t.emit('cart.item-added', { productId: 'p2' });
    await flush();

    expect(t.names('cart.item-added')).toEqual(['running', 'cancelled', 'running', 'done']);
    expect(fakes.mocks.toast.show.mock.lastCall).toEqual(['cart.added', 'success', { productId: 'p2' }]);
    expect(t.statusOf('cart.item-added')).toMatchObject({ status: 'done', runId: 'id-2' });
  });
});

describe('stop (HMR dispose)', () => {
  it('removes the listeners, aborts running flows and stops writing to the store', async () => {
    const fakes = fakePorts();
    const t = startRuntime(fakes);
    fakes.mocks.server.call.mockImplementation((_id: string, o: { signal: AbortSignal }) => new Promise((_r, reject) => {
      o.signal.addEventListener('abort', () => reject(o.signal.reason));
    }));

    t.emit('cart.add-item', DETAIL);
    await flush();
    const dispatch = vi.spyOn(fakes.store, 'dispatch');

    t.runtime.stop();
    await flush();

    expect(fakes.mocks.server.call.mock.calls[0]![1].signal.aborted).toBe(true);
    expect(t.names('cart.add-item')).toEqual(['running', 'cancelled']);
    expect(t.emit('cart.add-item', DETAIL)).toBe(false);
    expect(scopeFlows('cart/')).toBeTypeOf('function'); // no runtime: a no-op release
    // The cancelled status itself is delivered before the listener goes away; nothing after it.
    expect(dispatch.mock.calls.every(([action]) => (action as { type: string }).type === 'flows/flowStatusChanged')).toBe(true);
  });

  it('starting again replaces the previous runtime', () => {
    const first = startRuntime(fakePorts());
    const stop = vi.spyOn(first.runtime.trigger, 'stop');
    const second = startDomTrigger({ ports: fakePorts().ports, modules: fixtureFlowModules, base: '/src/flows', target: new EventTarget() });
    expect(stop).toHaveBeenCalled();
    second.stop();
  });
});
