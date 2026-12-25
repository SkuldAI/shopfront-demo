/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  ORDERS/ARCHIVE_ORDER.TS                                     — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  POST /api/orders/:id/archive   (Authorization: Bearer <session token>)  ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession         bearer session token → data.customer         ║
 * ║    • validateOrderId        route id → data.input via `input`            ║
 * ║    • archiveOwnedOrder      stamp archivedAt; 404 if not theirs          ║
 * ║    • formatArchivedOrder    shaped by the `output` schema                ║
 * ║                                                                          ║
 * ║  Orders are never deleted: archiving takes one out of the default list   ║
 * ║  (orders/list_orders) and nothing else. Its status, lines and totals     ║
 * ║  stay as they are, orders/get_order still answers it, and                ║
 * ║  orders/unarchive_order brings it back. Archiving twice keeps the first  ║
 * ║  date, so a repeated request is harmless.                                ║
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

export const triggers = [{ type: 'http', method: 'POST', path: 'orders/:id/archive' }];

export const input = z.object({
    id: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid order id'),
});

export const output = z.object({
    _id: z.string(),
    // When the customer archived the order (ISO).
    archivedAt: z.string(),
});

export default [
    requireSession,
    validateOrderId,
    archiveOwnedOrder,
    formatArchivedOrder,
];

type OrderIdInput = z.infer<typeof input>;

function validateOrderId(data: { params?: Record<string, string> }) {
    return { ...data, input: parseInput(input, { id: data.params?.id }) };
}

/**
 * The stamp only matches an order that is not archived yet, so the first date is kept. Another
 * customer's order answers 404, not 403: a 403 would confirm the id exists.
 */
async function archiveOwnedOrder(data: { customer: CustomerResponse; input: OrderIdInput }, unsafe: Pick<Unsafe, 'models' | 'clock'>) {
    const { Order } = unsafe.models;
    const owned = { _id: data.input.id, customerId: data.customer._id };

    const stamped = await Order.findOneAndUpdate(
        { ...owned, archivedAt: null },
        { $set: { archivedAt: unsafe.clock.date() } },
        { new: true },
    );
    const order = stamped ?? await Order.findOne(owned);

    if (!order) {
        throw new HttpError(404, 'order not found');
    }

    return { ...data, order: toOrderResponse(order) };
}

function formatArchivedOrder(data: { order: OrderResponse }) {
    return {
        response: { result: shapeOutput(output, data.order), success: true },
    };
}
