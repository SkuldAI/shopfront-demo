/**
 * orders/list_orders and orders/get_order: a customer sees only their own orders.
 * orders/archive_order and orders/unarchive_order: an order leaves the list and comes back; it is never deleted.
 */
import listOrders, * as listFlow from '../../src/flows/orders/list_orders';
import getOrder, * as getFlow from '../../src/flows/orders/get_order';
import archiveOrder, * as archiveFlow from '../../src/flows/orders/archive_order';
import unarchiveOrder, * as unarchiveFlow from '../../src/flows/orders/unarchive_order';
import { NOW } from '../support/fakes';
import { fakeShop, newId, shopFlows } from '../support/shopFakes';

function build() {
    const shop = fakeShop();
    const customer = shop.addCustomer();
    const other = shop.addCustomer({ email: 'kim@example.com' });
    const mug = shop.addProduct({ name: 'Ceramic mug', stock: 4 });
    const retired = shop.addProduct({ name: 'Linen napkin set', active: false });
    const line = (productId: string, name: string) => ({ productId, name, unitPriceCents: 1000, quantity: 1, lineTotalCents: 1000 });
    const order = (customerId: string, createdAt: string, lines = [line(mug._id, 'Ceramic mug')]) => {
        const doc = { _id: newId(), customerId, status: 'pending', lines, subtotalCents: 1000, shippingCents: 599, taxCents: 83, totalCents: 1682, currency: 'USD', paymentIntentId: null, paidAt: null, createdAt: new Date(createdAt) };
        shop.orders.docs.push(doc);
        return doc;
    };
    const first = order(customer._id, '2024-01-01T00:00:00Z', [line(mug._id, 'Ceramic mug'), line(retired._id, 'Linen napkin set')]);
    const second = order(customer._id, '2024-02-01T00:00:00Z');
    const theirs = order(other._id, '2024-03-01T00:00:00Z');
    const headers = { authorization: shop.signIn(customer) };
    const { run } = shopFlows(shop, {
        'orders/list_orders': listOrders, 'orders/get_order': getOrder,
        'orders/archive_order': archiveOrder, 'orders/unarchive_order': unarchiveOrder,
    });
    const stored = (id: string) => shop.orders.docs.find((doc) => doc._id === id)!;
    return {
        shop, first, second, theirs, stored,
        archive: (id: string) => run('orders/archive_order', { headers, params: { id } }),
        unarchive: (id: string) => run('orders/unarchive_order', { headers, params: { id } }),
        list: (query: Record<string, string> = {}) => run('orders/list_orders', { headers, query }),
        get: (id: string) => run('orders/get_order', { headers, params: { id } }),
    };
}

describe('orders/list_orders', () => {
    it('declares GET /api/orders', () => {
        expect(listFlow.triggers).toEqual([{ type: 'http', method: 'GET', path: 'orders' }]);
    });

    it('lists only the customer\'s orders, newest first, in the shape of `output`', async () => {
        const { list, first, second } = build();
        const out = await list();
        expect(listFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result.items.map((o: any) => o._id)).toEqual([second._id, first._id]);
        expect(out.response.result).toMatchObject({ page: 1, total: 2, pages: 1 });
    });

    it('pages', async () => {
        const out = await build().list({ limit: '1', page: '2' });
        expect(out.response.result).toMatchObject({ page: 2, limit: 1, total: 2, pages: 2 });
        expect(out.response.result.items).toHaveLength(1);
    });

    it('leaves archived orders out by default, in the items and in the total', async () => {
        const { list, archive, first, second } = build();
        await archive(second._id);

        const out = await list();
        expect(out.response.result.items.map((o: any) => [o._id, o.archivedAt])).toEqual([[first._id, null]]);
        expect(out.response.result).toMatchObject({ total: 1, pages: 1 });
    });

    it('lists only the archived orders with ?archived=true, and answers 400 for another value', async () => {
        const { list, archive, second } = build();
        expect((await list({ archived: 'true' })).response.result).toMatchObject({ items: [], total: 0 });

        await archive(second._id);
        const out = await list({ archived: 'true' });
        expect(listFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result.items.map((o: any) => [o._id, o.archivedAt])).toEqual([[second._id, NOW.toISOString()]]);
        expect((await list({ archived: 'false' })).response.result.total).toBe(1);

        await expect(list({ archived: 'yes' })).rejects.toMatchObject({ status: 400, description: expect.stringMatching(/archived/) });
    });
});

describe('orders/get_order', () => {
    it('declares GET /api/orders/:id', () => {
        expect(getFlow.triggers).toEqual([{ type: 'http', method: 'GET', path: 'orders/:id' }]);
    });

    it('answers the order with each line marked available or not', async () => {
        const { get, first } = build();
        const out = await get(first._id);
        expect(getFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result.lines.map((l: any) => [l.name, l.available])).toEqual([['Ceramic mug', true], ['Linen napkin set', false]]);
    });

    it('answers 404 for another customer\'s order and for an unknown id, 400 for a malformed one', async () => {
        const { get, theirs } = build();
        await expect(get(theirs._id)).rejects.toMatchObject({ status: 404, description: 'order not found' });
        await expect(get(newId())).rejects.toMatchObject({ status: 404 });
        await expect(get('latest')).rejects.toMatchObject({ status: 400 });
    });

    it('still answers an archived order, marked with the date it was archived', async () => {
        const { get, archive, first } = build();
        expect((await get(first._id)).response.result.archivedAt).toBeNull();

        await archive(first._id);
        const out = await get(first._id);
        expect(getFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result).toMatchObject({ _id: first._id, archivedAt: NOW.toISOString() });
    });
});

describe('orders/archive_order', () => {
    it('declares POST /api/orders/:id/archive', () => {
        expect(archiveFlow.triggers).toEqual([{ type: 'http', method: 'POST', path: 'orders/:id/archive' }]);
    });

    it('stamps the order and keeps everything else: nothing is deleted', async () => {
        const { shop, archive, stored, first } = build();
        const before = { ...stored(first._id) };

        const out = await archive(first._id);

        expect(out.response).toEqual({ result: { _id: first._id, archivedAt: NOW.toISOString() }, success: true });
        expect(archiveFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(shop.orders.docs).toHaveLength(3);
        expect(stored(first._id)).toMatchObject({ status: before.status, lines: before.lines, totalCents: before.totalCents });
        expect(new Date(stored(first._id).archivedAt).toISOString()).toBe(NOW.toISOString());
    });

    it('archiving twice keeps the first date', async () => {
        const { archive, stored, first } = build();
        await archive(first._id);
        const earlier = new Date('2024-05-05T00:00:00Z');
        stored(first._id).archivedAt = earlier;

        const again = await archive(first._id);

        expect(again.response.result).toEqual({ _id: first._id, archivedAt: earlier.toISOString() });
        expect(new Date(stored(first._id).archivedAt).toISOString()).toBe(earlier.toISOString());
    });

    it('answers 404 for another customer\'s order (which stays as it was) and for an unknown id, 400 for a malformed one', async () => {
        const { archive, stored, theirs } = build();
        await expect(archive(theirs._id)).rejects.toMatchObject({ status: 404, description: 'order not found' });
        expect(stored(theirs._id).archivedAt ?? null).toBeNull();
        await expect(archive(newId())).rejects.toMatchObject({ status: 404 });
        await expect(archive('latest')).rejects.toMatchObject({ status: 400 });
    });

    it('answers 401 without a session', async () => {
        const shop = fakeShop();
        const { run } = shopFlows(shop, { 'orders/archive_order': archiveOrder, 'orders/unarchive_order': unarchiveOrder });
        await expect(run('orders/archive_order', { params: { id: newId() } })).rejects.toMatchObject({ status: 401 });
        await expect(run('orders/unarchive_order', { params: { id: newId() } })).rejects.toMatchObject({ status: 401 });
    });
});

describe('orders/unarchive_order', () => {
    it('declares POST /api/orders/:id/unarchive', () => {
        expect(unarchiveFlow.triggers).toEqual([{ type: 'http', method: 'POST', path: 'orders/:id/unarchive' }]);
    });

    it('brings an archived order back into the list', async () => {
        const { list, archive, unarchive, stored, first, second } = build();
        await archive(first._id);

        const out = await unarchive(first._id);

        expect(out.response).toEqual({ result: { _id: first._id, archivedAt: null }, success: true });
        expect(unarchiveFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(stored(first._id).archivedAt).toBeNull();
        expect((await list()).response.result.items.map((o: any) => o._id)).toEqual([second._id, first._id]);
        expect((await list({ archived: 'true' })).response.result.total).toBe(0);
    });

    it('answers the same for an order that is not archived', async () => {
        const { unarchive, first } = build();
        expect((await unarchive(first._id)).response.result).toEqual({ _id: first._id, archivedAt: null });
    });

    it('answers 404 for another customer\'s order, which stays archived, and 400 for a malformed id', async () => {
        const { unarchive, stored, theirs } = build();
        stored(theirs._id).archivedAt = NOW;
        await expect(unarchive(theirs._id)).rejects.toMatchObject({ status: 404, description: 'order not found' });
        expect(stored(theirs._id).archivedAt).toBe(NOW);
        await expect(unarchive('latest')).rejects.toMatchObject({ status: 400 });
    });
});
