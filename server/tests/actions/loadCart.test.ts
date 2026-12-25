import { loadCart } from '@actions/cart/loadCart';
import { fakeShop, newId } from '../support/shopFakes';

describe('loadCart', () => {
    it('answers an empty cart for a customer who never added anything', async () => {
        const shop = fakeShop();
        const out = await loadCart({ customer: { _id: newId(), email: 'sam@example.com', name: null } }, { models: shop.models });
        expect(out.cart).toEqual({ items: [], itemCount: 0, subtotalCents: 0, currency: 'USD' });
    });

    it('loads only the signed-in customer\'s cart, with line totals and the subtotal', async () => {
        const shop = fakeShop();
        const mine = newId();
        const productId = newId();
        shop.carts.docs.push(
            { _id: newId(), customerId: newId(), items: [{ productId, name: 'Other', unitPriceCents: 1, quantity: 9 }] },
            { _id: newId(), customerId: mine, items: [{ productId, name: 'Ceramic mug', unitPriceCents: 1800, quantity: 2 }] },
        );

        const out = await loadCart({ customer: { _id: mine, email: 'sam@example.com', name: null } }, { models: shop.models });

        expect(out.cart).toEqual({
            items: [{ productId, name: 'Ceramic mug', unitPriceCents: 1800, quantity: 2, lineTotalCents: 3600 }],
            itemCount: 2,
            subtotalCents: 3600,
            currency: 'USD',
        });
    });
});
