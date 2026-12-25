/** checkout/checkout: re-price, validate, reserve stock, totals, pending order, payment intent. */
import checkout, * as checkoutFlow from '../../src/flows/checkout/checkout';
import { fakeShop, newId, shopFlows } from '../support/shopFakes';

function build() {
    const shop = fakeShop();
    const customer = shop.addCustomer();
    const mug = shop.addProduct({ name: 'Ceramic mug', priceCents: 1800, stock: 5 });
    const tote = shop.addProduct({ name: 'Canvas tote bag', priceCents: 2400, stock: 3 });
    const headers = { authorization: shop.signIn(customer) };
    const { ports, run } = shopFlows(shop, { 'checkout/checkout': checkout });
    const fillCart = (items: { productId: string; quantity: number; unitPriceCents?: number; name?: string }[]) => {
        shop.carts.docs.push({ _id: newId(), customerId: customer._id, items: items.map((i) => ({ name: 'stale name', unitPriceCents: 1, ...i })) });
    };
    return { shop, customer, mug, tote, ports, fillCart, checkout: (h: Record<string, unknown> = headers) => run('checkout/checkout', { headers: h }) };
}

describe('checkout/checkout', () => {
    it('declares POST /api/checkout', () => {
        expect(checkoutFlow.triggers).toEqual([{ type: 'http', method: 'POST', path: 'checkout' }]);
    });

    it('answers 401 without a session', async () => {
        await expect(build().checkout({})).rejects.toMatchObject({ status: 401 });
    });

    it('answers 400 for an empty cart and touches nothing', async () => {
        const { shop, ports, checkout } = build();
        await expect(checkout()).rejects.toMatchObject({ status: 400, description: 'cart is empty' });
        expect(shop.orders.docs).toHaveLength(0);
        expect(shop.products.model.updateOne).not.toHaveBeenCalled();
        expect(ports.payments.createIntent).not.toHaveBeenCalled();
    });

    it('creates a pending order at today\'s prices, reserves stock, opens a payment intent and clears the cart', async () => {
        const { shop, customer, mug, tote, ports, fillCart, checkout } = build();
        fillCart([{ productId: mug._id, quantity: 2, unitPriceCents: 1000 }, { productId: tote._id, quantity: 1 }]);

        const out = await checkout();

        // 2 × 1800 + 2400 = 6000 → free shipping; tax 8.25 % = 495.
        expect(out.status).toBe(201);
        expect(checkoutFlow.output.safeParse(out.response.result).success).toBe(true);
        const { order, payment } = out.response.result;
        expect(order).toMatchObject({
            status: 'pending',
            lines: [
                { productId: mug._id, name: 'Ceramic mug', unitPriceCents: 1800, quantity: 2, lineTotalCents: 3600 },
                { productId: tote._id, name: 'Canvas tote bag', unitPriceCents: 2400, quantity: 1, lineTotalCents: 2400 },
            ],
            subtotalCents: 6000, shippingCents: 0, taxCents: 495, totalCents: 6495, currency: 'USD',
            paymentIntentId: payment.intentId,
        });
        expect(ports.payments.createIntent).toHaveBeenCalledWith({ orderId: order._id, amountCents: 6495, currency: 'USD' });
        expect(shop.orders.docs[0]).toMatchObject({ customerId: customer._id, status: 'pending', paymentIntentId: payment.intentId, totalCents: 6495 });
        expect([mug.stock, tote.stock]).toEqual([3, 2]);
        expect(shop.carts.docs[0]!.items).toEqual([]);
    });

    it('charges shipping below the free-shipping threshold', async () => {
        const { fillCart, mug, checkout } = build();
        fillCart([{ productId: mug._id, quantity: 1 }]);
        const { order } = (await checkout()).response.result;
        expect(order).toMatchObject({ subtotalCents: 1800, shippingCents: 599, taxCents: 149, totalCents: 2548 });
    });

    it('answers 409 when a product is short of stock or no longer sold, and reserves nothing', async () => {
        const { shop, fillCart, mug, tote, checkout } = build();
        fillCart([{ productId: mug._id, quantity: 1 }, { productId: tote._id, quantity: 4 }]);
        await expect(checkout()).rejects.toMatchObject({ status: 409, description: 'only 3 of Canvas tote bag left in stock' });

        tote.active = false;
        shop.carts.docs[0]!.items[1].quantity = 1;
        await expect(checkout()).rejects.toMatchObject({ status: 409, description: 'Canvas tote bag is no longer available' });

        expect([mug.stock, tote.stock]).toEqual([5, 3]);
        expect(shop.orders.docs).toHaveLength(0);
    });

    it('puts back what it reserved when a later line sells out mid-checkout', async () => {
        const { shop, fillCart, mug, tote, ports, checkout } = build();
        fillCart([{ productId: mug._id, quantity: 2 }, { productId: tote._id, quantity: 1 }]);
        const real = shop.products.model.updateOne.getMockImplementation()!;
        shop.products.model.updateOne.mockImplementation(async (filter: any, update: any, options?: any) => (
            filter._id === tote._id && update.$inc.stock < 0 ? { matchedCount: 0, modifiedCount: 0, upsertedCount: 0 } : real(filter, update, options)
        ));

        await expect(checkout()).rejects.toMatchObject({ status: 409 });
        expect([mug.stock, tote.stock]).toEqual([5, 3]);
        expect(shop.orders.docs).toHaveLength(0);
        expect(ports.payments.createIntent).not.toHaveBeenCalled();
    });
});
