import { priceCart } from '@actions/checkout/priceCart';
import { fakeShop, newId } from '../support/shopFakes';

const cartOf = (items: { productId: string; name: string; unitPriceCents: number; quantity: number }[]) => ({
    items: items.map((item) => ({ ...item, lineTotalCents: item.unitPriceCents * item.quantity })),
    itemCount: items.reduce((count, item) => count + item.quantity, 0),
    subtotalCents: items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0),
    currency: 'USD',
});

describe('priceCart', () => {
    it('prices each line of data.cart at today\'s catalogue price, with the stock on hand', async () => {
        const shop = fakeShop();
        const mug = shop.addProduct({ name: 'Ceramic mug', priceCents: 2000, stock: 7 });
        const cart = cartOf([{ productId: mug._id.toString(), name: 'Old mug name', unitPriceCents: 1800, quantity: 2 }]);

        const out = await priceCart({ cart }, { models: shop.models });

        expect(out.cart).toBe(cart);
        expect(out.lines).toEqual([
            { productId: mug._id.toString(), name: 'Ceramic mug', unitPriceCents: 2000, quantity: 2, lineTotalCents: 4000, available: true, stock: 7 },
        ]);
    });

    it('keeps the remembered name and price of a product that is gone, marked unavailable', async () => {
        const shop = fakeShop();
        const gone = newId();

        const out = await priceCart({ cart: cartOf([{ productId: gone, name: 'Wool beanie', unitPriceCents: 2600, quantity: 1 }]) }, { models: shop.models });

        expect(out.lines).toEqual([
            { productId: gone, name: 'Wool beanie', unitPriceCents: 2600, quantity: 1, lineTotalCents: 2600, available: false, stock: 0 },
        ]);
    });

    it('does not read the catalogue for an empty cart', async () => {
        const find = jest.fn();
        const out = await priceCart({ cart: cartOf([]) }, { models: { Product: { find } } as any });

        expect(out.lines).toEqual([]);
        expect(find).not.toHaveBeenCalled();
    });
});
