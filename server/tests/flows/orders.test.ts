/** orders/list_orders and orders/get_order: a customer sees only their own orders. */
import listOrders, * as listFlow from '../../src/flows/orders/list_orders';
import getOrder, * as getFlow from '../../src/flows/orders/get_order';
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
    const { run } = shopFlows(shop, { 'orders/list_orders': listOrders, 'orders/get_order': getOrder });
    return {
        first, second, theirs,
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
});
