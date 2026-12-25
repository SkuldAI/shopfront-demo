/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  PRODUCTS/GET_PRODUCT.TS                                     — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  GET /api/products/:id                                         (no auth) ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • validateProductId      route id → data.productId via `input`        ║
 * ║    • loadProduct            the active product (404 when not sold)       ║
 * ║    • formatProduct          shaped by the `output` schema                ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { loadProduct } from '@actions/products/loadProduct';
import { OBJECT_ID_PATTERN } from '@lib/objectId';
import { parseInput, shapeOutput } from '@lib/validate';
import type { ProductResponse } from '@type/product';

export const triggers = [{ type: 'http', method: 'GET', path: 'products/:id' }];

export const input = z.object({
    id: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid product id'),
});

// The product shape is repeated in products/list_products on purpose: flows never import each other.
export const output = z.object({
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

export default [
    validateProductId,
    loadProduct,
    formatProduct,
];

function validateProductId(data: { params?: Record<string, string> }) {
    return { ...data, productId: parseInput(input, { id: data.params?.id }).id };
}

function formatProduct(data: { product: ProductResponse }) {
    return {
        response: { result: shapeOutput(output, data.product), success: true },
    };
}
