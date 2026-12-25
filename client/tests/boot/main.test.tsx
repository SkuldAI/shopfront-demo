// @vitest-environment jsdom
/**
 * Boot smoke test: importing main.tsx wires the whole runtime (ports → Flows → dom trigger →
 * router → React) without a server. A mistake in that wiring would take the entire app down, so
 * it gets one real run.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { store } from '@/store';
import { product } from '@/storybook/fixtures';
import { scopeFlows } from '@/triggers/dom';

describe('main.tsx', () => {
  afterAll(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('boots: the trigger is started, the router rendered a page and a click reaches a UI flow', async () => {
    // The one server answer of this run: the product the page reads after the flow navigates.
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ success: true, result: product() }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    // The router builds a `Request` for every navigation. Under jsdom the global AbortController is
    // jsdom's and `Request` is Node's, which refuses that signal: a stand-in with the fields the
    // router reads. A browser has one implementation of both.
    vi.stubGlobal('Request', class {
      readonly url: string; readonly method: string; readonly signal?: AbortSignal | null; readonly headers: Headers;
      constructor(url: string | URL, init: RequestInit = {}) {
        this.url = String(url); this.method = init.method ?? 'GET'; this.signal = init.signal; this.headers = new Headers(init.headers);
      }
    });
    document.body.innerHTML = '<div id="root"></div>';
    window.history.replaceState({}, '', '/login');

    await import('@/main');

    // The router rendered the sign-in route inside the root layout; no session is stored, so the
    // visitor is anonymous once the provider has looked.
    await vi.waitFor(() => expect(document.querySelector('#root')!.textContent).toContain('Sign in to buy and to see your orders.'));
    await vi.waitFor(() => expect(store.getState().account.status).toBe('anonymous'));

    // The trigger is running on the document with the app's flows and the real ports: a `flows:`
    // event is handled (the dispatch is cancelled), its status reaches the store, and the flow's
    // navigation moves the router.
    const handled = !document.dispatchEvent(new CustomEvent('flows:catalogue.open-product', { detail: { productId: 'p1' }, cancelable: true }));
    expect(handled).toBe(true);
    await vi.waitFor(() => expect(store.getState().flows.byEvent['catalogue.open-product']).toMatchObject({ status: 'done', flowId: 'catalogue/open_product' }));
    await vi.waitFor(() => expect(window.location.pathname).toBe('/products/p1'));

    // The product page read its product through the hook and the api client: one GET, no token.
    await vi.waitFor(() => expect(document.querySelector('#root')!.textContent).toContain('Green tea'));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(new URL(String(url)).pathname).toBe('/api/products/p1');
    expect(init!.method).toBe('GET');
    expect(init!.headers).not.toHaveProperty('Authorization');

    // An event no flow declares is nobody's, and no flow is route-scoped: holding a scope is harmless.
    expect(document.dispatchEvent(new CustomEvent('flows:cart.item-added', { detail: {}, cancelable: true }))).toBe(true);
    const release = scopeFlows('cart/');
    expect(release).toBeTypeOf('function');
    release();
    release();
  });
});
