/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  CART/REMOVE_ITEM.TS                                         — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  DELETE /api/cart/items/:productId                                       ║
 * ║                                (Authorization: Bearer <session token>)   ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession         bearer session token → data.customer         ║
 * ║    • validateRemoveItem     route productId → data.input via `input`     ║
 * ║    • removeFromCart         pull the line; 404 when it is not in the cart║
 * ║    • loadCart               the updated cart → data.cart                 ║
 * ║    • formatCart             shaped by the `output` schema                ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { requireSession } from '@actions/auth/requireSession';
import { loadCart } from '@actions/cart/loadCart';
import { HttpError } from '@lib/httpError';
import { OBJECT_ID_PATTERN } from '@lib/objectId';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { CartResponse } from '@type/cart';
import type { CustomerResponse } from '@type/customer';

export const triggers = [{ type: 'http', method: 'DELETE', path: 'cart/items/:productId' }];

export const input = z.object({
    productId: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid product id'),
});

// The cart shape is repeated in cart/get_cart and cart/add_item on purpose: flows never import each other.
export const output = z.object({
    items: z.array(z.object({
        productId: z.string(),
        name: z.string(),
        unitPriceCents: z.number().int(),
        quantity: z.number().int(),
        lineTotalCents: z.number().int(),
    })),
    itemCount: z.number().int(),
    subtotalCents: z.number().int(),
    currency: z.string(),
});

export default [
    requireSession,
    validateRemoveItem,
    removeFromCart,
    loadCart,
    formatCart,
];

type RemoveItemInput = z.infer<typeof input>;

function validateRemoveItem(data: { params?: Record<string, string> }) {
    return { ...data, input: parseInput(input, { productId: data.params?.productId }) };
}

async function removeFromCart(data: { customer: CustomerResponse; input: RemoveItemInput }, unsafe: Pick<Unsafe, 'models'>) {
    const result = await unsafe.models.Cart.updateOne(
        { customerId: data.customer._id, 'items.productId': data.input.productId },
        { $pull: { items: { productId: data.input.productId } } },
    );

    if (result.modifiedCount === 0) {
        throw new HttpError(404, 'item not in cart');
    }

    return data;
}

function formatCart(data: { cart: CartResponse }) {
    return {
        response: { result: shapeOutput(output, data.cart), success: true },
    };
}
