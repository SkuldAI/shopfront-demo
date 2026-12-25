/**
 * The API over REAL HTTP: the real `@skuldai/http-trigger` 2.x and the real flow files
 * (registered from the folder, as index.ts does), on a loopback port, with fake ports.
 * No database, nothing leaves the machine.
 *
 * It proves what unit tests of a flow cannot: routes from `triggers`, HttpError bodies on the
 * wire (the JSON body with `code` the client reads), and CORS for the headers UI flows send.
 */
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { Flows } from '@skuldai/flows';
import HttpTrigger from '@skuldai/http-trigger';
import { asModels, fakePorts } from '../support/fakes';
import { fakeShop } from '../support/shopFakes';

const FLOWS_DIR = path.join(__dirname, '..', '..', 'src', 'flows');
const AUTH = { Authorization: 'Bearer t', 'Content-Type': 'application/json' };

let http: HttpTrigger;
let base: string;

beforeAll(async () => {
    const ports = fakePorts({ models: asModels({ ...fakeShop().models }) });

    const flows = new Flows({ ports });
    await flows.registerFolder(FLOWS_DIR);
    flows.register('not-found', [function notFound() {
        return { status: 404, response: { result: 'Not Found', success: false } };
    }]);

    http = new HttpTrigger(flows, {}, {
        cors: { origin: ['http://localhost:8080'], allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Flow-Trace'], credentials: true },
    });
    await http.registerFolder(FLOWS_DIR);
    const server = http.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => http.close());

const post = (url: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}/${url}`, { method: 'POST', headers: { ...AUTH, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

describe('API over HTTP (http-trigger 2.x)', () => {
    it('registers the routes from the flow files, and no notes or account route', () => {
        const routes = http.routes().map((r) => `${r.method} ${r.pattern}`);
        expect(routes).toEqual(expect.arrayContaining(['GET /api/products', 'GET /api/cart', 'GET /api/health', 'POST /api/auth/signup', 'POST /api/checkout']));
        expect(routes.filter((r) => r.includes('/api/notes') || r.includes('/api/account'))).toEqual([]);
    });

    it('GET /api/products: a public read, as JSON', async () => {
        const res = await fetch(`${base}/products`);
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ success: true, result: { items: expect.any(Array), page: 1 } });
    });

    it('answers 400 with the validation message, 401 without a token, 404 for an unknown route', async () => {
        const invalid = await post('auth/signup', { email: 'not-an-email', password: 'correct horse' });
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toMatch(/^email: /);

        const anonymousOrders = await fetch(`${base}/orders`);
        expect(anonymousOrders.status).toBe(401);
        const anonymousCart = await fetch(`${base}/cart`);
        expect(anonymousCart.status).toBe(401);

        // Header-only auth: a token in the URL is not a credential.
        const queryTokenOrders = await fetch(`${base}/orders?token=t`);
        expect(queryTokenOrders.status).toBe(401);
        const queryTokenCart = await fetch(`${base}/cart?token=t`);
        expect(queryTokenCart.status).toBe(401);

        const missing = await post('nowhere', {});
        expect(missing.status).toBe(404);

        // An unmatched GET under /api is the not-found flow too (not the SPA fallback).
        const missingGet = await fetch(`${base}/nowhere`);
        expect(missingGet.status).toBe(404);
        expect(await missingGet.json()).toEqual({ result: 'Not Found', success: false });

        // The removed notes and account APIs are unknown routes like any other.
        expect((await fetch(`${base}/notes`, { headers: AUTH })).status).toBe(404);
        expect((await fetch(`${base}/account`, { headers: AUTH })).status).toBe(404);
    });

    it('allows the UI-flow headers in the CORS preflight', async () => {
        const res = await fetch(`${base}/checkout`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:8080', 'Access-Control-Request-Headers': 'idempotency-key,x-flow-trace' } });
        expect(res.status).toBe(204);
        expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:8080');
        expect(res.headers.get('access-control-allow-headers')).toMatch(/Idempotency-Key.*X-Flow-Trace/);
    });
});
