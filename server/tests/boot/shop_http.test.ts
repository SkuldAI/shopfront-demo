/**
 * The shop API over REAL HTTP: the real http-trigger and the real flow files registered from the
 * folder (as index.ts does), with fake ports and in-memory shop models. Proves the routes exist,
 * the webhook signature is checked over the bytes that came off the wire, and a shop session
 * token travels in the Authorization header.
 */
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { Flows } from '@skuldai/flows';
import HttpTrigger from '@skuldai/http-trigger';
import { hmacSha256 } from '@infra/hashing';
import { WEBHOOK_SECRET, fakePorts } from '../support/fakes';
import { fakeShop, newId } from '../support/shopFakes';

const FLOWS_DIR = path.join(__dirname, '..', '..', 'src', 'flows');

let http: HttpTrigger;
let base: string;
const shop = fakeShop();
const order = { _id: newId(), customerId: newId(), status: 'pending', paymentIntentId: 'pi_wire', lines: [] };

beforeAll(async () => {
    shop.orders.docs.push(order);
    shop.addProduct({ name: 'Ceramic mug' });
    const flows = new Flows({ ports: fakePorts({ models: shop.models }) });
    await flows.registerFolder(FLOWS_DIR);
    http = new HttpTrigger(flows, {}, {});
    await http.registerFolder(FLOWS_DIR);
    const server = http.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => http.close());

describe('shop API over HTTP', () => {
    it('registers every shop route', () => {
        const routes = http.routes().map((r) => `${r.method} ${r.pattern}`);
        expect(routes).toEqual(expect.arrayContaining([
            'POST /api/auth/signup', 'POST /api/auth/login', 'GET /api/products', 'GET /api/products/:id',
            'GET /api/cart', 'POST /api/cart/items', 'DELETE /api/cart/items/:productId', 'POST /api/checkout',
            'GET /api/orders', 'GET /api/orders/:id', 'POST /api/orders/:id/archive', 'POST /api/orders/:id/unarchive', 'POST /api/payments/webhook',
        ]));
    });

    it('signs up, then reads the cart with the session token', async () => {
        const signup = await fetch(`${base}/auth/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'wire@example.com', password: 'correct horse' }),
        });
        expect(signup.status).toBe(201);
        const { result } = await signup.json() as { result: { token: string } };

        const cart = await fetch(`${base}/cart`, { headers: { Authorization: `Bearer ${result.token}` } });
        expect(cart.status).toBe(200);
        expect(((await cart.json()) as { result: unknown }).result).toMatchObject({ items: [], subtotalCents: 0 });

        expect((await fetch(`${base}/cart`)).status).toBe(401);
    });

    it('checks the webhook signature over the raw bytes', async () => {
        // Whitespace that JSON.parse would discard still counts for the signature.
        const raw = '{ "id": "evt_wire", "type": "payment_intent.succeeded", "data": { "paymentIntentId": "pi_wire" } }';
        const post = (signature: string) => fetch(`${base}/payments/webhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Payment-Signature': signature },
            body: raw,
        });

        const forged = await post(`sha256=${hmacSha256(WEBHOOK_SECRET, JSON.stringify(JSON.parse(raw)))}`);
        expect(forged.status).toBe(400);
        expect(await forged.json()).toBe('invalid signature');
        expect(order.status).toBe('pending');

        const genuine = await post(`sha256=${hmacSha256(WEBHOOK_SECRET, raw)}`);
        expect(genuine.status).toBe(200);
        expect(await genuine.json()).toEqual({ result: { received: true, duplicate: false }, success: true });
        expect(order.status).toBe('paid');
    });
});
