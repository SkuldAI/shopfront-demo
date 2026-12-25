/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  ORDERS/LIST_ORDERS.TS                                       — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  GET /api/orders?page=1&limit=20&archived=false                          ║
 * ║                                (Authorization: Bearer <session token>)   ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession         bearer session token → data.customer         ║
 * ║    • parseOrderQuery        query string → data.input via `input`        ║
 * ║    • queryOrders            the customer's orders, newest first, paged   ║
 * ║    • formatOrders           one page, shaped by the `output` schema      ║
 * ║                                                                          ║
 * ║  Archived orders are left out by default; `?archived=true` lists only    ║
 * ║  those. The total and the pages count the same side as the items.        ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { requireSession } from '@actions/auth/requireSession';
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, pageOf, skipFor } from '@lib/paging';
import { toOrderResponse } from '@lib/shopResponse';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Page } from '@lib/paging';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse } from '@type/customer';
import type { OrderResponse } from '@type/order';

export const triggers = [{ type: 'http', method: 'GET', path: 'orders' }];

export const input = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
    // A query string has no booleans: 'true' lists the archived orders, 'false' (the default) the others.
    archived: z.enum(['true', 'false']).default('false'),
});

// The order shape is repeated in checkout/checkout and orders/get_order on purpose: flows never import each other.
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
    currency: z.string(),
    paymentIntentId: z.string().nullable(),
    paidAt: z.string().nullable(),
    createdAt: z.string(),
    archivedAt: z.string().nullable(),
});

export const output = z.object({
    items: z.array(order),
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
});

export default [
    requireSession,
    parseOrderQuery,
    queryOrders,
    formatOrders,
];

type OrderQuery = z.infer<typeof input>;

function parseOrderQuery(data: { query?: Record<string, string> }) {
    return { ...data, input: parseInput(input, data.query ?? {}) };
}

async function queryOrders(data: { customer: CustomerResponse; input: OrderQuery }, unsafe: Pick<Unsafe, 'models'>) {
    const { page, limit } = data.input;
    // `archivedAt: null` also matches the orders stored before archiving, which have no such field.
    const filter = { customerId: data.customer._id, archivedAt: data.input.archived === 'true' ? { $ne: null } : null };

    const [documents, total] = await Promise.all([
        unsafe.models.Order.find(filter).sort({ createdAt: -1 }).skip(skipFor(page, limit)).limit(limit),
        unsafe.models.Order.countDocuments(filter),
    ]);

    return { ...data, orders: documents.map(toOrderResponse), page: pageOf(page, limit, total) };
}

function formatOrders(data: { orders: OrderResponse[]; page: Page }) {
    return {
        response: { result: shapeOutput(output, { items: data.orders, ...data.page }), success: true },
    };
}
