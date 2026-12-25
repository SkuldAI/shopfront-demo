/**
 * Discount codes across the three flows that know about them: checkout/checkout applies and
 * redeems a code, cart/get_cart previews it, orders/get_order shows what was applied.
 */
import checkout, * as checkoutFlow from '../../src/flows/checkout/checkout';
import getCart, * as getCartFlow from '../../src/flows/cart/get_cart';
import getOrder, * as getOrderFlow from '../../src/flows/orders/get_order';
import { fakeShop, newId, shopFlows } from '../support/shopFakes';

function build() {
    const shop = fakeShop();
    const customer = shop.addCustomer();
    const mug = shop.addProduct({ name: 'Ceramic mug', priceCents: 1800, stock: 5 });
    const tote = shop.addProduct({ name: 'Canvas tote bag', priceCents: 2400, stock: 3 });
    const headers = { authorization: shop.signIn(customer) };
    const { ports, run } = shopFlows(shop, { 'checkout/checkout': checkout, 'cart/get_cart': getCart, 'orders/get_order': getOrder });
    const fillCart = (items: { productId: string; quantity: number }[]) => {
        shop.carts.docs.push({ _id: newId(), customerId: customer._id, items: items.map((i) => ({ name: 'Ceramic mug', unitPriceCents: 1800, ...i })) });
    };
    /** 2 mugs + 1 tote = 6000 subtotal, free shipping, tax 495, total 6495. */
    const fillBigCart = () => fillCart([{ productId: mug._id, quantity: 2 }, { productId: tote._id, quantity: 1 }]);
    return {
        shop, customer, mug, tote, ports, fillCart, fillBigCart,
        checkout: (body?: unknown) => run('checkout/checkout', { headers, body }),
        cart: (query: Record<string, string> = {}) => run('cart/get_cart', { headers, query }),
        order: (id: string) => run('orders/get_order', { headers, params: { id } }),
    };
}

/** What a rejected checkout must leave behind: no order, no stock held, no payment, the cart intact. */
function expectNothingHappened({ shop, mug, tote, ports }: ReturnType<typeof build>) {
    expect(shop.orders.docs).toHaveLength(0);
    expect([mug.stock, tote.stock]).toEqual([5, 3]);
    expect(ports.payments.createIntent).not.toHaveBeenCalled();
    expect(shop.carts.docs[0]!.items).toHaveLength(2);
}

describe('checkout/checkout with a discount code', () => {
    it('declares the optional discountCode input', () => {
        expect(checkoutFlow.input.safeParse({}).success).toBe(true);
        expect(checkoutFlow.input.safeParse({ discountCode: 'WELCOME10' }).success).toBe(true);
        expect(checkoutFlow.input.safeParse({ discountCode: 'X'.repeat(33) }).success).toBe(false);
    });

    it('applies a percent code: the discount comes off the total and is stored on the order', async () => {
        const t = build();
        t.fillBigCart();
        t.shop.addDiscount({ code: 'WELCOME10', type: 'percent', value: 10 });

        const out = await t.checkout({ discountCode: 'WELCOME10' });

        expect(out.status).toBe(201);
        expect(checkoutFlow.output.safeParse(out.response.result).success).toBe(true);
        const { order } = out.response.result;
        expect(order).toMatchObject({
            subtotalCents: 6000, shippingCents: 0, taxCents: 495, totalCents: 5895,
            discount: { code: 'WELCOME10', amountCents: 600 },
        });
        expect(t.shop.orders.docs[0]).toMatchObject({ discountCode: 'WELCOME10', discountCents: 600, totalCents: 5895 });
        expect(t.ports.payments.createIntent).toHaveBeenCalledWith({ orderId: order._id, amountCents: 5895, currency: 'USD' });
    });

    it('applies a fixed code', async () => {
        const t = build();
        t.fillBigCart();
        t.shop.addDiscount({ code: 'SAVE5', type: 'fixed', value: 500 });

        const { order } = (await t.checkout({ discountCode: 'SAVE5' })).response.result;

        expect(order).toMatchObject({ totalCents: 5995, discount: { code: 'SAVE5', amountCents: 500 } });
    });

    it('matches the code case-insensitively and trimmed', async () => {
        const t = build();
        t.fillBigCart();
        t.shop.addDiscount({ code: 'WELCOME10' });

        const { order } = (await t.checkout({ discountCode: '  welcome10 ' })).response.result;

        expect(t.shop.discounts.model.findOne).toHaveBeenCalledWith({ code: 'WELCOME10' });
        expect(order.discount).toEqual({ code: 'WELCOME10', amountCents: 600 });
    });

    it('caps the discount at the subtotal: shipping and tax are still paid, the total is never negative', async () => {
        const t = build();
        t.fillCart([{ productId: t.mug._id, quantity: 1 }]);
        t.shop.addDiscount({ code: 'BIGGIFT', type: 'fixed', value: 10_000 });

        const { order } = (await t.checkout({ discountCode: 'BIGGIFT' })).response.result;

        // 1800 subtotal, 599 shipping, 149 tax = 2548; 1800 off → 748.
        expect(order).toMatchObject({ subtotalCents: 1800, shippingCents: 599, taxCents: 149, totalCents: 748, discount: { amountCents: 1800 } });
    });

    it('counts a redemption', async () => {
        const t = build();
        t.fillBigCart();
        const code = t.shop.addDiscount({ code: 'SAVE5', type: 'fixed', value: 500, maxRedemptions: 10, redemptions: 2 });

        await t.checkout({ discountCode: 'SAVE5' });

        expect(code.redemptions).toBe(3);
    });

    it.each([
        ['unknown', {}, 'NOPE', 'discount_invalid'],
        ['switched off', { active: false }, 'WELCOME10', 'discount_invalid'],
        ['expired', { expiresAt: new Date('2024-01-01T00:00:00Z') }, 'WELCOME10', 'discount_expired'],
        ['not yet valid', { startsAt: new Date('2024-02-01T00:00:00Z') }, 'WELCOME10', 'discount_not_yet_valid'],
        ['below its minimum', { minSubtotalCents: 6001 }, 'WELCOME10', 'discount_min_subtotal'],
        ['used up', { maxRedemptions: 5, redemptions: 5 }, 'WELCOME10', 'discount_exhausted'],
    ])('answers 400 for a code that is %s, and reserves, orders and redeems nothing', async (_label, fields, entered, code) => {
        const t = build();
        t.fillBigCart();
        const discount = t.shop.addDiscount({ code: 'WELCOME10', ...fields });

        await expect(t.checkout({ discountCode: entered })).rejects.toMatchObject({ status: 400, response: { code, success: false } });

        expectNothingHappened(t);
        expect(discount.redemptions).toBe(fields.redemptions ?? 0);
    });

    it('answers discount_exhausted when another checkout took the last use in between', async () => {
        const t = build();
        t.fillBigCart();
        const discount = t.shop.addDiscount({ maxRedemptions: 1, redemptions: 0 });
        // The read sees one use left; the conditional increment then finds none.
        const realFindOne = t.shop.discounts.model.findOne.getMockImplementation()!;
        t.shop.discounts.model.findOne.mockImplementationOnce(async (filter: any) => {
            const seen = await realFindOne(filter);
            discount.redemptions = 1;
            return seen;
        });

        await expect(t.checkout({ discountCode: 'WELCOME10' })).rejects.toMatchObject({ status: 400, response: { code: 'discount_exhausted' } });

        expectNothingHappened(t);
        expect(discount.redemptions).toBe(1);
    });

    it('without a code behaves as before: no discount, nothing about discounts is read', async () => {
        for (const body of [undefined, {}, { discountCode: '' }, { discountCode: null }]) {
            const t = build();
            t.fillBigCart();

            const { order } = (await t.checkout(body)).response.result;

            expect(order).toMatchObject({ subtotalCents: 6000, shippingCents: 0, taxCents: 495, totalCents: 6495, discount: null });
            expect(t.shop.orders.docs[0]).toMatchObject({ discountCode: null, discountCents: 0, totalCents: 6495 });
            expect(t.shop.discounts.model.findOne).not.toHaveBeenCalled();
            expect(t.shop.discounts.model.updateOne).not.toHaveBeenCalled();
        }
    });

    it('answers 400 for a discountCode that is not a string', async () => {
        const t = build();
        t.fillBigCart();
        await expect(t.checkout({ discountCode: 10 })).rejects.toMatchObject({ status: 400, description: expect.stringMatching(/^discountCode:/) });
        expectNothingHappened(t);
    });
});

describe('cart/get_cart discount preview', () => {
    it('declares the optional discountCode query', () => {
        expect(getCartFlow.input.safeParse({}).success).toBe(true);
        expect(getCartFlow.input.safeParse({ discountCode: 'SAVE5' }).success).toBe(true);
    });

    it('previews the discount and the discounted subtotal next to the normal totals, without redeeming', async () => {
        const t = build();
        t.fillBigCart(); // cart prices: 3 × 1800 = 5400
        const code = t.shop.addDiscount({ code: 'WELCOME10', maxRedemptions: 10 });

        const out = await t.cart({ discountCode: 'welcome10' });

        expect(getCartFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result).toMatchObject({
            itemCount: 3, subtotalCents: 5400,
            discount: { code: 'WELCOME10', amountCents: 540 },
            discountedSubtotalCents: 4860,
        });
        expect(code.redemptions).toBe(0);
        expect(t.shop.discounts.model.updateOne).not.toHaveBeenCalled();
    });

    it('caps the preview at the subtotal', async () => {
        const t = build();
        t.fillCart([{ productId: t.mug._id, quantity: 1 }]);
        t.shop.addDiscount({ code: 'BIGGIFT', type: 'fixed', value: 10_000 });

        const out = await t.cart({ discountCode: 'BIGGIFT' });

        expect(out.response.result).toMatchObject({ subtotalCents: 1800, discount: { amountCents: 1800 }, discountedSubtotalCents: 0 });
    });

    it.each([
        ['unknown', {}, 'NOPE', 'discount_invalid'],
        ['expired', { expiresAt: new Date('2024-01-01T00:00:00Z') }, 'WELCOME10', 'discount_expired'],
        ['below its minimum', { minSubtotalCents: 5401 }, 'WELCOME10', 'discount_min_subtotal'],
    ])('answers 400 for a code that is %s, like checkout', async (_label, fields, entered, code) => {
        const t = build();
        t.fillBigCart();
        t.shop.addDiscount({ code: 'WELCOME10', ...fields });
        await expect(t.cart({ discountCode: entered })).rejects.toMatchObject({ status: 400, response: { code } });
    });

    it('without a code answers the plain cart, exactly as before', async () => {
        const t = build();
        t.fillBigCart();
        for (const query of [{}, { discountCode: '' }]) {
            const out = await t.cart(query);
            expect(Object.keys(out.response.result).sort()).toEqual(['currency', 'itemCount', 'items', 'subtotalCents']);
        }
        expect(t.shop.discounts.model.findOne).not.toHaveBeenCalled();
    });
});

describe('orders/get_order discount', () => {
    it('shows the code and the amount applied at checkout', async () => {
        const t = build();
        t.fillBigCart();
        t.shop.addDiscount({ code: 'SAVE5', type: 'fixed', value: 500 });
        const placed = (await t.checkout({ discountCode: 'SAVE5' })).response.result.order;

        const out = await t.order(placed._id);

        expect(getOrderFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result).toMatchObject({ _id: placed._id, totalCents: 5995, discount: { code: 'SAVE5', amountCents: 500 } });
    });

    it('shows discount: null for an order without one, including orders stored before discount codes', async () => {
        const t = build();
        t.fillBigCart();
        const placed = (await t.checkout()).response.result.order;
        const legacy = {
            _id: newId(), customerId: t.customer._id, status: 'paid', currency: 'USD', paymentIntentId: null, paidAt: null, createdAt: new Date(),
            lines: [{ productId: t.mug._id, name: 'Ceramic mug', unitPriceCents: 1800, quantity: 1, lineTotalCents: 1800 }],
            subtotalCents: 1800, shippingCents: 599, taxCents: 149, totalCents: 2548,
        };
        t.shop.orders.docs.push(legacy);

        expect((await t.order(placed._id)).response.result.discount).toBeNull();
        expect((await t.order(legacy._id)).response.result.discount).toBeNull();
    });
});
