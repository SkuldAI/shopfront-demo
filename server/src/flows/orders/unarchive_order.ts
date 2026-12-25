/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  ORDERS/UNARCHIVE_ORDER.TS                                   — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  POST /api/orders/:id/unarchive (Authorization: Bearer <session token>)  ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession         bearer session token → data.customer         ║
 * ║    • validateOrderId        route id → data.input via `input`            ║
 * ║    • restoreOwnedOrder      clear archivedAt; 404 if not theirs          ║
 * ║    • formatRestoredOrder    shaped by the `output` schema                ║
 * ║                                                                          ║
 * ║  The reverse of orders/archive_order: the order is listed again by       ║
 * ║  orders/list_orders. Restoring an order that is not archived changes     ║
 * ║  nothing and answers the same.                                           ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { requireSession } from '@actions/auth/requireSession';
import { HttpError } from '@lib/httpError';
import { OBJECT_ID_PATTERN } from '@lib/objectId';
import { toOrderResponse } from '@lib/shopResponse';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse } from '@type/customer';
import type { OrderResponse } from '@type/order';

export const triggers = [{ type: 'http', method: 'POST', path: 'orders/:id/unarchive' }];

export const input = z.object({
    id: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid order id'),
});

export const output = z.object({
    _id: z.string(),
    // Always null here: the order is back in the customer's list.
    archivedAt: z.null(),
});

export default [
    requireSession,
    validateOrderId,
    restoreOwnedOrder,
    formatRestoredOrder,
];

type OrderIdInput = z.infer<typeof input>;

function validateOrderId(data: { params?: Record<string, string> }) {
    return { ...data, input: parseInput(input, { id: data.params?.id }) };
}

/** Another customer's order answers 404, not 403: a 403 would confirm the id exists. */
async function restoreOwnedOrder(data: { customer: CustomerResponse; input: OrderIdInput }, unsafe: Pick<Unsafe, 'models'>) {
    const order = await unsafe.models.Order.findOneAndUpdate(
        { _id: data.input.id, customerId: data.customer._id },
        { $set: { archivedAt: null } },
        { new: true },
    );

    if (!order) {
        throw new HttpError(404, 'order not found');
    }

    return { ...data, order: toOrderResponse(order) };
}

function formatRestoredOrder(data: { order: OrderResponse }) {
    return {
        response: { result: shapeOutput(output, data.order), success: true },
    };
}
