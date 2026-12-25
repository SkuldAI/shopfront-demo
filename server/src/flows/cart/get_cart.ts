/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  CART/GET_CART.TS                                            — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  GET /api/cart?discountCode=WELCOME10                                    ║
 * ║                                (Authorization: Bearer <session token>)   ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession         bearer session token → data.customer         ║
 * ║    • parseCartQuery         query → data.discountCode (or null)          ║
 * ║    • loadCart               the customer's cart (empty when none yet)    ║
 * ║    • loadDiscount           code → data.discountRule; 400 if unusable    ║
 * ║    • previewDiscount        discount + discounted subtotal onto the cart ║
 * ║    • formatCart             shaped by the `output` schema                ║
 * ║                                                                          ║
 * ║  A preview only: nothing is redeemed. Same 400s and `code`s as checkout. ║
 * ║  Without a code the response is the plain cart, as before.               ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { requireSession } from '@actions/auth/requireSession';
import { loadCart } from '@actions/cart/loadCart';
import { loadDiscount } from '@actions/discounts/loadDiscount';
import { MAX_DISCOUNT_CODE_LENGTH, discountFor, normalizeDiscountCode } from '@lib/discount';
import { parseInput, shapeOutput } from '@lib/validate';
import type { CartResponse } from '@type/cart';
import type { DiscountRule } from '@type/discount';

export const triggers = [{ type: 'http', method: 'GET', path: 'cart' }];

/** An empty or blank `discountCode` is the same as none. */
export const input = z.object({
    discountCode: z.string().trim().max(MAX_DISCOUNT_CODE_LENGTH, `must be at most ${MAX_DISCOUNT_CODE_LENGTH} characters`).optional(),
});

// The cart shape is repeated in cart/add_item and cart/remove_item on purpose: flows never import each other.
// Only here: `discount` and `discountedSubtotalCents`, present when a `discountCode` was asked for.
// Shipping and tax are added at checkout, on the undiscounted subtotal.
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
    discount: z.object({ code: z.string(), amountCents: z.number().int() }).optional(),
    discountedSubtotalCents: z.number().int().optional(),
    currency: z.string(),
});

export default [
    requireSession,
    parseCartQuery,
    loadCart,
    loadDiscount,
    previewDiscount,
    formatCart,
];

function parseCartQuery(data: { query?: Record<string, string> }) {
    const { discountCode } = parseInput(input, data.query ?? {});
    return { ...data, discountCode: discountCode ? normalizeDiscountCode(discountCode) : null };
}

/** The cart's own (last seen) prices; checkout re-prices and checks the code again. */
function previewDiscount(data: { cart: CartResponse; discountRule: DiscountRule | null }) {
    if (!data.discountRule) return data;

    const discount = discountFor(data.discountRule, data.cart.subtotalCents);
    return {
        ...data,
        cart: { ...data.cart, discount, discountedSubtotalCents: data.cart.subtotalCents - discount.amountCents },
    };
}

function formatCart(data: { cart: CartResponse }) {
    return {
        response: { result: shapeOutput(output, data.cart), success: true },
    };
}
