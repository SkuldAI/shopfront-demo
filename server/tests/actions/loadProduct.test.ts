import { loadProduct } from '@actions/products/loadProduct';
import { fakeShop, newId } from '../support/shopFakes';

describe('loadProduct', () => {
    it('answers 400 for a missing or malformed id, without querying', async () => {
        const shop = fakeShop();
        await expect(loadProduct({}, { models: shop.models })).rejects.toMatchObject({ status: 400 });
        await expect(loadProduct({ productId: 'mug' }, { models: shop.models })).rejects.toMatchObject({ status: 400 });
        expect(shop.products.model.findOne).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown product and for one no longer sold', async () => {
        const shop = fakeShop();
        const retired = shop.addProduct({ active: false });
        await expect(loadProduct({ productId: newId() }, { models: shop.models })).rejects.toMatchObject({ status: 404, description: 'product not found' });
        await expect(loadProduct({ productId: retired._id }, { models: shop.models })).rejects.toMatchObject({ status: 404 });
    });

    it('puts the projection on data.product', async () => {
        const shop = fakeShop();
        const mug = shop.addProduct({ name: 'Ceramic mug', priceCents: 1800, stock: 3 });
        const out = await loadProduct({ productId: mug._id }, { models: shop.models });
        expect(out.product).toMatchObject({ _id: mug._id, name: 'Ceramic mug', priceCents: 1800, stock: 3, inStock: true });
    });
});
