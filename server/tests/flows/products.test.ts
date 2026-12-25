/** products/list_products and products/get_product: the public catalogue. */
import listProducts, * as listFlow from '../../src/flows/products/list_products';
import getProduct, * as getFlow from '../../src/flows/products/get_product';
import { fakeShop, newId, shopFlows } from '../support/shopFakes';

function build() {
    const shop = fakeShop();
    shop.addProduct({ name: 'Ceramic mug', category: 'kitchen', priceCents: 1800 });
    shop.addProduct({ name: 'Canvas tote bag', category: 'bags', priceCents: 2400 });
    shop.addProduct({ name: 'Enamel camping mug', category: 'kitchen', priceCents: 1500 });
    shop.addProduct({ name: 'Retired mug', category: 'kitchen', active: false });
    const { run } = shopFlows(shop, { 'products/list_products': listProducts, 'products/get_product': getProduct });
    return {
        shop,
        list: (query: Record<string, string> = {}) => run('products/list_products', { query }),
        get: (id: string) => run('products/get_product', { params: { id } }),
    };
}

describe('products/list_products', () => {
    it('declares GET /api/products', () => {
        expect(listFlow.triggers).toEqual([{ type: 'http', method: 'GET', path: 'products' }]);
    });

    it('lists active products by name, in the shape of `output`', async () => {
        const out = await build().list();
        expect(listFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result.items.map((p: any) => p.name)).toEqual(['Canvas tote bag', 'Ceramic mug', 'Enamel camping mug']);
        expect(out.response.result).toMatchObject({ page: 1, limit: 20, total: 3, pages: 1 });
    });

    it('filters by search text (case-insensitive) and category, and pages', async () => {
        const { list } = build();
        expect((await list({ q: 'MUG' })).response.result.items.map((p: any) => p.name)).toEqual(['Ceramic mug', 'Enamel camping mug']);
        expect((await list({ category: 'Bags' })).response.result.items.map((p: any) => p.name)).toEqual(['Canvas tote bag']);
        expect((await list({ page: '2', limit: '2' })).response.result).toMatchObject({ page: 2, limit: 2, total: 3, pages: 2, items: [{ name: 'Enamel camping mug' }] });
    });

    it('treats search text literally', async () => {
        expect((await build().list({ q: 'mug (' })).response.result.items).toEqual([]);
    });

    it('answers 400 for a limit above the maximum', async () => {
        await expect(build().list({ limit: '500' })).rejects.toMatchObject({ status: 400, description: expect.stringMatching(/limit/) });
    });
});

describe('products/get_product', () => {
    it('declares GET /api/products/:id', () => {
        expect(getFlow.triggers).toEqual([{ type: 'http', method: 'GET', path: 'products/:id' }]);
    });

    it('answers the product in the shape of `output`', async () => {
        const { shop, get } = build();
        const out = await get(shop.products.docs[0]!._id);
        expect(getFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result).toMatchObject({ name: 'Ceramic mug', priceCents: 1800, inStock: true });
    });

    it('answers 404 for an unknown or retired product and 400 for a malformed id', async () => {
        const { shop, get } = build();
        await expect(get(newId())).rejects.toMatchObject({ status: 404 });
        await expect(get(shop.products.docs[3]!._id)).rejects.toMatchObject({ status: 404 });
        await expect(get('mug')).rejects.toMatchObject({ status: 400, description: 'id: must be a valid product id' });
    });
});
