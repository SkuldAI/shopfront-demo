/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  ORDERS/GET_ORDER.TS                                         — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  GET /api/orders/:id           (Authorization: Bearer <session token>)   ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession             bearer session token → data.customer     ║
 * ║    • validateOrderId            route id → data.input via `input`        ║
 * ║    • loadOwnedOrder             the customer's order; 404 if not theirs  ║
 * ║    • loadLineProducts           the products of the lines still sold     ║
 * ║    • attachProductAvailability  per line: can it be bought again?        ║
 * ║    • formatOrder                shaped by the `output` schema            ║
 * ║                                                                          ║
 * ║  An archived order is still answered here, marked by `archivedAt`: only  ║
 * ║  the default list of orders/list_orders leaves it out.                   ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { requireSession } from '@actions/auth/requireSession';
import { HttpError } from '@lib/httpError';
import { OBJECT_ID_PATTERN } from '@lib/objectId';
import { toOrderResponse, toProductResponse } from '@lib/shopResponse';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse } from '@type/customer';
import type { OrderResponse } from '@type/order';
import type { ProductResponse } from '@type/product';

export const triggers = [{ type: 'http', method: 'GET', path: 'orders/:id' }];

export const input = z.object({
    id: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid order id'),
});

// The order shape is repeated in checkout/checkout and orders/list_orders on purpose: flows never
// import each other. Here each line also says whether it can be bought again.
export const output = z.object({
    _id: z.string(),
    status: z.enum(['pending', 'paid', 'failed']),
    lines: z.array(z.object({
        productId: z.string(),
        name: z.string(),
        unitPriceCents: z.number().int(),
        quantity: z.number().int(),
        lineTotalCents: z.number().int(),
        available: z.boolean(),
    })),
    subtotalCents: z.number().int(),
    shippingCents: z.number().int(),
    taxCents: z.number().int(),
    totalCents: z.number().int(),
    // The code applied at checkout and the cents it took off; null when the order had none.
    discount: z.object({ code: z.string(), amountCents: z.number().int() }).nullable(),
    currency: z.string(),
    paymentIntentId: z.string().nullable(),
    paidAt: z.string().nullable(),
    createdAt: z.string(),
    // When the customer archived the order; null while it is in their list.
    archivedAt: z.string().nullable(),
});

export default [
    requireSession,
    validateOrderId,
    loadOwnedOrder,
    loadLineProducts,
    attachProductAvailability,
    formatOrder,
];

type OrderIdInput = z.infer<typeof input>;

function validateOrderId(data: { params?: Record<string, string> }) {
    return { ...data, input: parseInput(input, { id: data.params?.id }) };
}

/** Another customer's order answers 404, not 403: a 403 would confirm the id exists. */
async function loadOwnedOrder(data: { customer: CustomerResponse; input: OrderIdInput }, unsafe: Pick<Unsafe, 'models'>) {
    const order = await unsafe.models.Order.findOne({ _id: data.input.id, customerId: data.customer._id });

    if (!order) {
        throw new HttpError(404, 'order not found');
    }

    return { ...data, order: toOrderResponse(order) };
}

/**
 * One lookup per order line, through the models port: the product while it is still sold
 * (`active`), else null. A line whose lookup fails (a malformed id, a database error) is null
 * too: the order is still shown, that line just cannot be bought again.
 */
async function loadLineProducts(data: { order: OrderResponse }, unsafe: Pick<Unsafe, 'models'>) {
    const { Product } = unsafe.models;

    const lineProducts: (ProductResponse | null)[] = await Promise.all(data.order.lines.map(async (line) => {
        try {
            if (!Product.base.isValidObjectId(line.productId)) return null;
            const product = await Product.findOne({ _id: line.productId, active: true });
            return product ? toProductResponse(product) : null;
        } catch {
            return null;
        }
    }));

    return { ...data, lineProducts };
}

/** For the "buy again" button: a line is available while its product is still sold and in stock. */
function attachProductAvailability(data: { order: OrderResponse; lineProducts: (ProductResponse | null)[] }) {
    const lines = data.order.lines.map((line, index) => ({ ...line, available: data.lineProducts[index]?.inStock ?? false }));

    return { ...data, order: { ...data.order, lines } };
}

function formatOrder(data: { order: OrderResponse }) {
    return {
        response: { result: shapeOutput(output, data.order), success: true },
    };
}
