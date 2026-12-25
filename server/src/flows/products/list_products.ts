/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  PRODUCTS/LIST_PRODUCTS.TS                                   — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  GET /api/products?q=mug&category=kitchen&page=1&limit=20     (no auth)  ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • parseProductQuery      query string → data.input via `input`        ║
 * ║    • queryProducts          active products, filtered + paged, by name   ║
 * ║    • formatProducts         one page, shaped by the `output` schema      ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, escapeRegExp, pageOf, skipFor } from '@lib/paging';
import { toProductResponse } from '@lib/shopResponse';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { Page } from '@lib/paging';
import type { ProductResponse } from '@type/product';

export const triggers = [{ type: 'http', method: 'GET', path: 'products' }];

export const input = z.object({
    q: z.string().trim().max(100, 'must be at most 100 characters').optional(),
    category: z.string().trim().toLowerCase().max(50).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
});

// The product shape is repeated in products/get_product on purpose: flows never import each other.
const product = z.object({
    _id: z.string(),
    sku: z.string(),
    name: z.string(),
    description: z.string(),
    category: z.string(),
    priceCents: z.number().int(),
    currency: z.string(),
    stock: z.number().int(),
    inStock: z.boolean(),
});

export const output = z.object({
    items: z.array(product),
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
});

export default [
    parseProductQuery,
    queryProducts,
    formatProducts,
];

type ProductQuery = z.infer<typeof input>;

function parseProductQuery(data: { query?: Record<string, string> }) {
    return { ...data, input: parseInput(input, data.query ?? {}) };
}

async function queryProducts(data: { input: ProductQuery }, unsafe: Pick<Unsafe, 'models'>) {
    const { q, category, page, limit } = data.input;
    const filter: Record<string, unknown> = { active: true };
    if (q) filter.name = { $regex: escapeRegExp(q), $options: 'i' };
    if (category) filter.category = category;

    const [documents, total] = await Promise.all([
        unsafe.models.Product.find(filter).sort({ name: 1 }).skip(skipFor(page, limit)).limit(limit),
        unsafe.models.Product.countDocuments(filter),
    ]);

    return { ...data, products: documents.map(toProductResponse), page: pageOf(page, limit, total) };
}

function formatProducts(data: { products: ProductResponse[]; page: Page }) {
    return {
        response: { result: shapeOutput(output, { items: data.products, ...data.page }), success: true },
    };
}
