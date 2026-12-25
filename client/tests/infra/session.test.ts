// @vitest-environment jsdom
/**
 * The shop session in the browser: where the token lives, when it stops counting, and that every
 * request (the api client's reads and the server port's flow calls share `authFetch`) carries it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/infra/apiClient';
import { authFetch } from '@/infra/authFetch';
import { serverRoutes } from '@/infra/contracts.gen';
import { createServerPort } from '@/infra/serverPort';
import { clearSession, onSessionRejected, readSession, rejectSession, sessionToken, writeSession } from '@/infra/session';
import { createSessionPort } from '@/infra/sessionPort';
import { STORAGE_KEYS } from '@/lib/storageKeys';

const SESSION = { token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: { _id: 'c1', email: 'ada@example.com', name: 'Ada' } };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('infra/session', () => {
  beforeEach(() => localStorage.clear());

  it('writes, reads and clears the session under one storage key', () => {
    expect(readSession()).toBeNull();
    expect(sessionToken()).toBeNull();

    writeSession(SESSION);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.shopSession)!)).toEqual(SESSION);
    expect(readSession()).toEqual(SESSION);
    expect(sessionToken()).toBe('t-1');

    clearSession();
    expect(localStorage.getItem(STORAGE_KEYS.shopSession)).toBeNull();
    expect(sessionToken()).toBeNull();
  });

  it('a session past its expiry is no session', () => {
    writeSession(SESSION);
    expect(readSession(Date.parse('2030-12-31T23:59:59.000Z'))).toEqual(SESSION);
    expect(readSession(Date.parse('2031-01-01T00:00:00.000Z'))).toBeNull();
    expect(readSession(Date.parse('2031-06-01T00:00:00.000Z'))).toBeNull();
  });

  it.each([
    ['not json', '{oops'],
    ['no token', JSON.stringify({ ...SESSION, token: '' })],
    ['no customer', JSON.stringify({ token: 't-1', expiresAt: SESSION.expiresAt })],
    ['a customer without an email', JSON.stringify({ ...SESSION, customer: { _id: 'c1' } })],
    ['null', 'null'],
  ])('ignores a stored value that is not a session: %s', (_, raw) => {
    localStorage.setItem(STORAGE_KEYS.shopSession, raw);
    expect(readSession()).toBeNull();
    expect(sessionToken()).toBeNull();
  });

  it('rejecting the current token clears it and tells the listeners once', () => {
    writeSession(SESSION);
    const listener = vi.fn();
    const off = onSessionRejected(listener);

    rejectSession('t-1');
    expect(readSession()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);

    rejectSession('t-1'); // already gone
    expect(listener).toHaveBeenCalledTimes(1);

    writeSession(SESSION);
    off();
    rejectSession('t-1');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('a late 401 for an older token does not sign the new session out', () => {
    writeSession({ ...SESSION, token: 't-2' });
    const listener = vi.fn();
    const off = onSessionRejected(listener);

    rejectSession('t-1');

    expect(sessionToken()).toBe('t-2');
    expect(listener).not.toHaveBeenCalled();
    off();
  });

  it('the session port starts and ends the stored session', () => {
    const port = createSessionPort();
    port.start(SESSION);
    expect(readSession()).toEqual(SESSION);
    port.end();
    expect(readSession()).toBeNull();
  });
});

describe('infra/authFetch with a shop session', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const sent = (call = 0) => {
    const [url, init] = fetchMock.mock.calls[call]!;
    return { url: new URL(String(url)), init: init!, headers: init!.headers as Record<string, string> };
  };

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends no Authorization header without a session', async () => {
    fetchMock.mockResolvedValue(json(200, { items: [] }));
    await authFetch('products');
    expect(sent().headers).not.toHaveProperty('Authorization');
    expect(sent().url.pathname).toBe('/api/products');
  });

  it('the api client (the read hooks) sends the session token as a Bearer token', async () => {
    writeSession(SESSION);
    fetchMock.mockResolvedValue(json(200, { items: [], itemCount: 0, subtotalCents: 0, currency: 'USD' }));

    await api.get('cart', { discountCode: 'WELCOME10' });

    expect(sent().headers.Authorization).toBe('Bearer t-1');
    expect(sent().url.pathname).toBe('/api/cart');
    expect(sent().url.searchParams.get('discountCode')).toBe('WELCOME10');
  });

  it('the server port (the UI flows) sends the same token', async () => {
    writeSession(SESSION);
    fetchMock.mockResolvedValue(json(200, { order: { _id: 'o1' } }));

    await createServerPort({ request: authFetch, routes: serverRoutes }).call('checkout/checkout', { input: { discountCode: 'WELCOME10' }, runId: 'run-1' });

    const { headers, init, url } = sent();
    expect(headers.Authorization).toBe('Bearer t-1');
    expect(init.method).toBe('POST');
    expect(url.pathname).toBe('/api/checkout');
    expect(JSON.parse(String(init.body))).toEqual({ discountCode: 'WELCOME10' });
  });

  it('leaves an empty query value out: a cart without a code is `GET /api/cart`', async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    await authFetch('cart', { query: { discountCode: undefined, q: '', page: 2 } });
    expect(sent().url.search).toBe('?page=2');
  });

  it('after sign out no token is sent', async () => {
    writeSession(SESSION);
    createSessionPort().end();
    fetchMock.mockResolvedValue(json(200, {}));
    await authFetch('products');
    expect(sent().headers).not.toHaveProperty('Authorization');
  });

  it('a 401 for the token that was sent ends the session; a 401 without a token does not shout', async () => {
    const listener = vi.fn();
    const off = onSessionRejected(listener);

    fetchMock.mockResolvedValue(json(401, { result: 'unauthorized' }));
    await authFetch('cart');
    expect(listener).not.toHaveBeenCalled();

    writeSession(SESSION);
    const response = await authFetch('cart');
    expect(response.status).toBe(401);
    expect(readSession()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('any other failure keeps the session', async () => {
    writeSession(SESSION);
    fetchMock.mockResolvedValue(json(409, { result: 'out of stock' }));
    await authFetch('cart/items', { method: 'POST', body: { productId: 'p1', quantity: 1 } });
    expect(sessionToken()).toBe('t-1');
  });
});
