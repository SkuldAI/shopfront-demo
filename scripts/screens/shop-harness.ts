/**
 * The seeded shop `npm run screens:capture` takes its print-screens of: the REAL server flows
 * (registered from server/src/flows, as server/index.ts does) behind the real http-trigger, which
 * also serves the real client build (client/dist), on a free loopback port. Only the database is
 * replaced: the shop models are the in-memory stand-ins the server tests use
 * (server/tests/support/shopFakes.ts), so nothing needs MongoDB and nothing leaves the machine.
 *
 * The data is fixed, and written through the shop's own API wherever a flow exists for it:
 *   • the catalogue and the discount codes of `npm run seed` (scripts/db/shopData.ts)
 *   • a demo customer (POST /api/auth/signup)
 *   • three paid orders: cart → POST /api/checkout (two with a discount code) → a signed
 *     `payment_intent.succeeded` on POST /api/payments/webhook
 *   • three lines in the cart (POST /api/cart/items), left for the cart and checkout screens
 * Order dates are then set to fixed days, so a page shows the same dates on every run.
 *
 * When it is ready it prints one line of JSON (`{ ready, origin, session, productId, orderId }`)
 * and serves until it is killed. Started by scripts/screens-capture.mjs inside the server's
 * module context (cwd server/, the @infra/* aliases; no .env file is read).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

// The in-memory models wrap their methods in `jest.fn(impl)` so tests can assert on calls.
// Outside Jest the implementation itself is all that is needed.
(globalThis as any).jest = { fn: (impl: unknown) => impl };

/* eslint-disable @typescript-eslint/no-require-imports */
const { Flows } = require('@skuldai/flows');
const HttpTrigger = require('@skuldai/http-trigger').default ?? require('@skuldai/http-trigger');
const { createMemoryIdempotencyStore } = require('@skuldai/flows-hoa');
const { buildPorts } = require('@infra/ports');
const { hmacSha256 } = require('@infra/hashing');
const { fakeShop } = require('../../server/tests/support/shopFakes');
const { DISCOUNTS, PRODUCTS } = require('../db/shopData');
/* eslint-enable @typescript-eslint/no-require-imports */

const ROOT = path.resolve(__dirname, '..', '..');
const FLOWS_DIR = path.join(ROOT, 'server', 'src', 'flows');
const SPA = path.join(ROOT, 'client', 'dist');
const WEBHOOK_SECRET = 'screens-capture-webhook-secret';
const DEMO = { email: 'demo@example.com', password: 'correct horse battery', name: 'Demo Customer' };

/** What the screens show. `sku` → quantity. */
const FIRST_ORDER = { lines: { 'KIT-MUG-01': 2, 'KIT-NAP-01': 1 }, discountCode: 'WELCOME10', createdAt: '2026-03-02T09:30:00.000Z' };
const SECOND_ORDER = { lines: { 'STA-NOTE-01': 1, 'STA-MARK-01': 2 }, discountCode: null, createdAt: '2026-03-09T16:05:00.000Z' };
const THIRD_ORDER = { lines: { 'BAG-TOTE-01': 1, 'APP-SOCK-01': 2 }, discountCode: 'SAVE5', createdAt: '2026-03-14T11:20:00.000Z' };
const CART = { 'BAG-TOTE-01': 1, 'KIT-MUG-02': 2, 'APP-SOCK-01': 1 };
/** The product of the Product screen. */
const SHOWN_SKU = 'BAG-TOTE-01';

async function main() {
    if (!fs.existsSync(path.join(SPA, 'index.html'))) {
        throw new Error('client/dist/index.html is missing: run `npm run build` first');
    }

    const shop = fakeShop();
    for (const product of PRODUCTS) shop.addProduct({ ...product, currency: 'USD', active: true });
    for (const discount of DISCOUNTS) shop.addDiscount({ ...discount, active: true, redemptions: 0 });

    const silent = () => undefined;
    const ports = {
        ...buildPorts(),
        log: { debug: silent, info: silent, warn: silent, error: (message: string, meta?: unknown) => console.error('shop-harness:', message, meta ?? '') },
        config: { firebaseConfigured: () => false, corsOrigins: () => [], port: () => 0, paymentsWebhookSecret: () => WEBHOOK_SECRET },
        db: { readyState: () => 1 },
        models: shop.models,
        idempotency: createMemoryIdempotencyStore({ now: () => Date.now() }),
    };

    const flows = new Flows({ ports });
    await flows.registerFolder(FLOWS_DIR);
    const http = new HttpTrigger(flows, {}, { staticPath: SPA });
    await http.registerFolder(FLOWS_DIR);
    const server = http.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    let token = '';
    const call = async (method: string, route: string, body?: unknown, headers: Record<string, string> = {}) => {
        const raw = typeof body === 'string' ? body : body === undefined ? undefined : JSON.stringify(body);
        const response = await fetch(`${origin}/api/${route}`, {
            method,
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
            body: raw,
        });
        const answer = await response.json().catch(() => null) as { result?: any } | null;
        if (!response.ok) throw new Error(`${method} /api/${route} answered ${response.status}: ${JSON.stringify(answer)}`);
        return answer?.result;
    };

    const idOf = (sku: string) => String(shop.products.docs.find((product: { sku: string }) => product.sku === sku)!._id);
    const fillCart = async (lines: Record<string, number>) => {
        for (const [sku, quantity] of Object.entries(lines)) await call('POST', 'cart/items', { productId: idOf(sku), quantity });
    };
    const placePaidOrder = async (spec: { lines: Record<string, number>; discountCode: string | null; createdAt: string }, n: number) => {
        await fillCart(spec.lines);
        const placed = await call('POST', 'checkout', spec.discountCode ? { discountCode: spec.discountCode } : {});
        const event = JSON.stringify({ id: `evt_screens_${n}`, type: 'payment_intent.succeeded', data: { paymentIntentId: placed.payment.intentId } });
        await call('POST', 'payments/webhook', event, { 'X-Payment-Signature': `sha256=${hmacSha256(WEBHOOK_SECRET, event)}` });
        const stored = shop.orders.docs.find((order: { _id: unknown }) => String(order._id) === placed.order._id)!;
        stored.createdAt = new Date(spec.createdAt);
        stored.paidAt = new Date(Date.parse(spec.createdAt) + 60_000);
        return placed.order._id as string;
    };

    const session = await call('POST', 'auth/signup', DEMO);
    token = session.token;
    const orderId = await placePaidOrder(FIRST_ORDER, 1);
    await placePaidOrder(SECOND_ORDER, 2);
    await placePaidOrder(THIRD_ORDER, 3);
    await fillCart(CART);

    console.log(JSON.stringify({ ready: true, origin, session, productId: idOf(SHOWN_SKU), orderId }));
}

main().catch((error) => {
    console.error(`shop-harness: ${(error as Error).stack ?? error}`);
    process.exit(1);
});
