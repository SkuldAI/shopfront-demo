/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  CHECKOUT/CHECKOUT.TS                                        — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  POST /api/checkout            (Authorization: Bearer <session token>)   ║
 * ║                                body: { discountCode? }                   ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession       bearer session token → data.customer           ║
 * ║    • handleJson           parse the request body onto data.body          ║
 * ║    • validateCheckout     body → data.discountCode (upper-case or null)  ║
 * ║    • loadCart             the customer's cart → data.cart                ║
 * ║    • priceCart            cart lines at today's prices, stock on hand    ║
 * ║    • validateCart         400 empty cart; 409 unsold or short stock      ║
 * ║    • loadDiscount         the code → data.discountRule; 400 if unusable  ║
 * ║    • priceDiscount        cents off the subtotal; 400 below the minimum  ║
 * ║    • redeemDiscount       count one use; 400 if the last one just went   ║
 * ║    • reserveStock         decrement stock per line; undo all on a miss   ║
 * ║    • computeTotals        subtotal, shipping, tax, total - discount      ║
 * ║    • createPendingOrder   insert the order with status 'pending'         ║
 * ║    • createPaymentIntent  payments port → intent id on the order         ║
 * ║    • clearCart            empty the customer's cart                      ║
 * ║    • formatCheckout       201, order + payment, shaped by `output`       ║
 * ║                                                                          ║
 * ║  The order stays 'pending' until payments/webhook marks it paid or       ║
 * ║  failed. A rejected discount code answers 400 with a `code` in the body  ║
 * ║  (discount_invalid, _not_yet_valid, _expired, _exhausted, _min_subtotal) ║
 * ║  before any stock is reserved. No code: nothing about discounts runs.    ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { handleJson } from '@skuldai/http-trigger/dist';
import { requireSession } from '@actions/auth/requireSession';
import { loadCart } from '@actions/cart/loadCart';
import { priceCart } from '@actions/checkout/priceCart';
import { loadDiscount } from '@actions/discounts/loadDiscount';
import { MAX_DISCOUNT_CODE_LENGTH, discountFor, discountHttpError, discountedTotals, normalizeDiscountCode } from '@lib/discount';
import { HttpError } from '@lib/httpError';
import { CURRENCY, orderTotals, subtotalCents } from '@lib/money';
import { toOrderResponse } from '@lib/shopResponse';
import { parseInput, shapeOutput } from '@lib/validate';
import type { OrderTotals } from '@lib/money';
import type { CheckoutLine } from '@actions/checkout/priceCart';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse } from '@type/customer';
import type { AppliedDiscount, DiscountRule } from '@type/discount';
import type { OrderResponse } from '@type/order';

export const triggers = [{ type: 'http', method: 'POST', path: 'checkout' }];

/** An empty or blank `discountCode` is the same as none. */
export const input = z.object({
    discountCode: z.string().trim().max(MAX_DISCOUNT_CODE_LENGTH, `must be at most ${MAX_DISCOUNT_CODE_LENGTH} characters`).nullish(),
});

// The order shape is repeated in orders/list_orders and orders/get_order on purpose: flows never import each other.
const order = z.object({
    _id: z.string(),
    status: z.enum(['pending', 'paid', 'failed']),
    lines: z.array(z.object({
        productId: z.string(),
        name: z.string(),
        unitPriceCents: z.number().int(),
        quantity: z.number().int(),
        lineTotalCents: z.number().int(),
    })),
    subtotalCents: z.number().int(),
    shippingCents: z.number().int(),
    taxCents: z.number().int(),
    totalCents: z.number().int(),
    discount: z.object({ code: z.string(), amountCents: z.number().int() }).nullable(),
    currency: z.string(),
    paymentIntentId: z.string().nullable(),
    paidAt: z.string().nullable(),
    createdAt: z.string(),
});

export const output = z.object({
    order,
    payment: z.object({ intentId: z.string(), clientSecret: z.string() }),
});

export default [
    requireSession,
    handleJson,
    validateCheckout,
    loadCart,
    priceCart,
    validateCart,
    loadDiscount,
    priceDiscount,
    redeemDiscount,
    reserveStock,
    computeTotals,
    createPendingOrder,
    createPaymentIntent,
    clearCart,
    formatCheckout,
];

function validateCheckout(data: { body?: unknown }) {
    const { discountCode } = parseInput(input, data.body);
    return { ...data, discountCode: discountCode ? normalizeDiscountCode(discountCode) : null };
}

function validateCart(data: { lines: CheckoutLine[] }) {
    if (data.lines.length === 0) {
        throw new HttpError(400, 'cart is empty');
    }

    const unavailable = data.lines.find((line) => !line.available);
    if (unavailable) {
        throw new HttpError(409, `${unavailable.name} is no longer available`);
    }

    const short = data.lines.find((line) => line.quantity > line.stock);
    if (short) {
        throw new HttpError(409, `only ${short.stock} of ${short.name} left in stock`);
    }

    return data;
}

/** `data.discount`: the code and the cents it takes off today's subtotal, or null without a code. */
function priceDiscount(data: { lines: CheckoutLine[]; discountRule: DiscountRule | null }) {
    const discount = data.discountRule ? discountFor(data.discountRule, subtotalCents(data.lines)) : null;
    return { ...data, discount };
}

/**
 * Counts the use before any stock is held. With a cap, the increment is conditional
 * (`redemptions < maxRedemptions`), so two checkouts can never both take the last use.
 */
async function redeemDiscount(data: { discountRule: DiscountRule | null }, unsafe: Pick<Unsafe, 'models'>) {
    const rule = data.discountRule;
    if (!rule) return data;

    const capped = rule.maxRedemptions !== null ? { redemptions: { $lt: rule.maxRedemptions } } : {};
    const result = await unsafe.models.Discount.updateOne({ _id: rule._id, active: true, ...capped }, { $inc: { redemptions: 1 } });

    if (result.matchedCount !== 1) {
        throw discountHttpError('discount_exhausted', `discount code ${rule.code} has been used up`);
    }
    return data;
}

/**
 * One conditional decrement per line (`stock >= quantity`), so two checkouts can never sell the
 * same last unit. When a line misses, the lines already reserved are put back and nothing stays held.
 */
async function reserveStock(data: { lines: CheckoutLine[] }, unsafe: Pick<Unsafe, 'models'>) {
    const reserved: CheckoutLine[] = [];

    for (const line of data.lines) {
        const result = await unsafe.models.Product.updateOne(
            { _id: line.productId, active: true, stock: { $gte: line.quantity } },
            { $inc: { stock: -line.quantity } },
        );

        if (result.modifiedCount !== 1) {
            await Promise.all(reserved.map((done) => unsafe.models.Product.updateOne(
                { _id: done.productId },
                { $inc: { stock: done.quantity } },
            )));
            throw new HttpError(409, `${line.name} just sold out; nothing was reserved`);
        }

        reserved.push(line);
    }

    return data;
}

function computeTotals(data: { lines: CheckoutLine[]; discount: AppliedDiscount | null }) {
    return { ...data, totals: discountedTotals(orderTotals(data.lines), data.discount) };
}

async function createPendingOrder(
    data: { customer: CustomerResponse; lines: CheckoutLine[]; totals: OrderTotals; discount: AppliedDiscount | null },
    unsafe: Pick<Unsafe, 'models'>,
) {
    const created = await unsafe.models.Order.create({
        customerId: data.customer._id,
        status: 'pending',
        lines: data.lines.map(({ productId, name, unitPriceCents, quantity, lineTotalCents }) => (
            { productId, name, unitPriceCents, quantity, lineTotalCents }
        )),
        ...data.totals,
        discountCode: data.discount?.code ?? null,
        discountCents: data.discount?.amountCents ?? 0,
        currency: CURRENCY,
    });

    return { ...data, order: toOrderResponse(created) };
}

async function createPaymentIntent(data: { order: OrderResponse }, unsafe: Pick<Unsafe, 'models' | 'payments'>) {
    const intent = await unsafe.payments.createIntent({
        orderId: data.order._id,
        amountCents: data.order.totalCents,
        currency: data.order.currency,
    });

    await unsafe.models.Order.updateOne({ _id: data.order._id }, { $set: { paymentIntentId: intent.id } });

    return {
        ...data,
        order: { ...data.order, paymentIntentId: intent.id },
        payment: { intentId: intent.id, clientSecret: intent.clientSecret },
    };
}

async function clearCart(data: { customer: CustomerResponse }, unsafe: Pick<Unsafe, 'models'>) {
    await unsafe.models.Cart.updateOne({ customerId: data.customer._id }, { $set: { items: [] } });
    return data;
}

function formatCheckout(data: { order: OrderResponse; payment: { intentId: string; clientSecret: string } }) {
    return {
        status: 201,
        response: { result: shapeOutput(output, { order: data.order, payment: data.payment }), success: true },
    };
}
