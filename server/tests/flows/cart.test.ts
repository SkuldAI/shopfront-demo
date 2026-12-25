/** cart/get_cart, cart/add_item, cart/remove_item behind requireSession. */
import getCart, * as getCartFlow from '../../src/flows/cart/get_cart';
import addItem, * as addItemFlow from '../../src/flows/cart/add_item';
import removeItem, * as removeItemFlow from '../../src/flows/cart/remove_item';
import { fakeShop, newId, shopFlows } from '../support/shopFakes';

function build() {
    const shop = fakeShop();
    const customer = shop.addCustomer();
    const mug = shop.addProduct({ name: 'Ceramic mug', priceCents: 1800, stock: 5 });
    const tote = shop.addProduct({ name: 'Canvas tote bag', priceCents: 2400, stock: 30 });
    const headers = { authorization: shop.signIn(customer) };
    const { run } = shopFlows(shop, { 'cart/get_cart': getCart, 'cart/add_item': addItem, 'cart/remove_item': removeItem });
    return {
        shop, customer, mug, tote,
        get: (h: Record<string, unknown> = headers) => run('cart/get_cart', { headers: h }),
        add: (body: unknown) => run('cart/add_item', { headers, body }),
        remove: (productId: string) => run('cart/remove_item', { headers, params: { productId } }),
    };
}

describe('cart flows', () => {
    it('declare their routes', () => {
        expect(getCartFlow.triggers).toEqual([{ type: 'http', method: 'GET', path: 'cart' }]);
        expect(addItemFlow.triggers).toEqual([{ type: 'http', method: 'POST', path: 'cart/items' }]);
        expect(removeItemFlow.triggers).toEqual([{ type: 'http', method: 'DELETE', path: 'cart/items/:productId' }]);
    });

    it('answer 401 without a session', async () => {
        await expect(build().get({})).rejects.toMatchObject({ status: 401 });
    });

    it('get_cart answers an empty cart before the first add', async () => {
        const out = await build().get();
        expect(out.response.result).toEqual({ items: [], itemCount: 0, subtotalCents: 0, currency: 'USD' });
    });
});

describe('cart/add_item', () => {
    it('adds a line, then raises its quantity when the same product is added again', async () => {
        const { add, get, mug, tote } = build();
        await add({ productId: mug._id });
        await add({ productId: tote._id, quantity: 2 });
        const out = await add({ productId: mug._id, quantity: 2 });

        expect(addItemFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result).toMatchObject({
            items: [
                { productId: mug._id, name: 'Ceramic mug', unitPriceCents: 1800, quantity: 3, lineTotalCents: 5400 },
                { productId: tote._id, quantity: 2, lineTotalCents: 4800 },
            ],
            itemCount: 5,
            subtotalCents: 10200,
        });
        expect((await get()).response.result).toEqual(out.response.result);
    });

    it('answers 409 when the cart would hold more than the stock, and leaves the cart as it was', async () => {
        const { add, get, mug } = build();
        await add({ productId: mug._id, quantity: 4 });
        await expect(add({ productId: mug._id, quantity: 2 })).rejects.toMatchObject({ status: 409, description: 'only 5 left in stock' });
        expect((await get()).response.result.items[0].quantity).toBe(4);
    });

    it('answers 400 above the per-line limit, 400 for a bad quantity, 404 for an unknown product', async () => {
        const { add, tote } = build();
        await add({ productId: tote._id, quantity: 20 });
        await expect(add({ productId: tote._id, quantity: 1 })).rejects.toMatchObject({ status: 400 });
        await expect(add({ productId: tote._id, quantity: 0 })).rejects.toMatchObject({ status: 400, description: expect.stringMatching(/quantity/) });
        await expect(add({ productId: newId() })).rejects.toMatchObject({ status: 404 });
    });

    it('answers 400 when the cart would hold more than 50 units, and leaves the cart as it was', async () => {
        const { add, get, shop } = build();
        const [lamp, rug, vase] = ['Desk lamp', 'Wool rug', 'Glass vase'].map((name) => shop.addProduct({ name, priceCents: 1000, stock: 40 }));
        await add({ productId: lamp._id, quantity: 20 });
        await add({ productId: rug._id, quantity: 20 });
        await add({ productId: vase._id, quantity: 5 });
        const before = (await get()).response.result;

        // 45 in the cart: 6 more of a line that is under its own limit would make 51.
        await expect(add({ productId: vase._id, quantity: 6 })).rejects.toMatchObject({ status: 400, description: 'a cart holds at most 50 items' });

        expect(before.itemCount).toBe(45);
        expect((await get()).response.result).toEqual(before);
    });

    it('accepts a cart that lands exactly on 50 units, then refuses one more of any product', async () => {
        const { add, get, shop, mug } = build();
        const [lamp, rug, vase] = ['Desk lamp', 'Wool rug', 'Glass vase'].map((name) => shop.addProduct({ name, priceCents: 1000, stock: 40 }));
        await add({ productId: lamp._id, quantity: 20 });
        await add({ productId: rug._id, quantity: 20 });

        const out = await add({ productId: vase._id, quantity: 10 });

        expect(out.response.result.itemCount).toBe(50);
        await expect(add({ productId: mug._id })).rejects.toMatchObject({ status: 400, description: 'a cart holds at most 50 items' });
        expect((await get()).response.result).toEqual(out.response.result);
    });

    it('keeps the per-line limit of 20 in a cart that is far below 50 units', async () => {
        const { add, get, tote } = build();
        await add({ productId: tote._id, quantity: 15 });

        await expect(add({ productId: tote._id, quantity: 6 })).rejects.toMatchObject({ status: 400, description: 'at most 20 of one product per cart' });
        await expect(add({ productId: tote._id, quantity: 21 })).rejects.toMatchObject({ status: 400, description: expect.stringMatching(/quantity/) });

        expect((await get()).response.result.itemCount).toBe(15);
        expect((await add({ productId: tote._id, quantity: 5 })).response.result.itemCount).toBe(20);
    });
});

describe('cart/remove_item', () => {
    it('removes the line and answers the updated cart', async () => {
        const { add, remove, mug, tote } = build();
        await add({ productId: mug._id });
        await add({ productId: tote._id });

        const out = await remove(mug._id);

        expect(removeItemFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result.items.map((i: any) => i.productId)).toEqual([tote._id]);
    });

    it('answers 404 for a product that is not in the cart and 400 for a malformed id', async () => {
        const { remove, mug } = build();
        await expect(remove(mug._id)).rejects.toMatchObject({ status: 404, description: 'item not in cart' });
        await expect(remove('mug')).rejects.toMatchObject({ status: 400 });
    });
});
