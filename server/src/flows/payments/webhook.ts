/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  PAYMENTS/WEBHOOK.TS                                         — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  POST /api/payments/webhook     (no session; X-Payment-Signature header) ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • readRawBody          the exact request bytes → data.rawBody         ║
 * ║    • verifySignature      HMAC-SHA256(secret, raw body) vs header; 400   ║
 * ║    • parseEvent           raw body → data.event via the `input` schema   ║
 * ║    • claimEvent           record the event id; processed once = replay   ║
 * ║    • applyPaymentEvent    pending order → paid, or failed + restock      ║
 * ║    • markEventProcessed   stamp the event so a replay is a no-op         ║
 * ║    • formatAck            200 { received, duplicate }                    ║
 * ║                                                                          ║
 * ║  The signature covers the raw bytes, so this flow reads the body itself  ║
 * ║  (`readBody` from http-trigger) instead of `handleJson`. The secret is   ║
 * ║  PAYMENTS_WEBHOOK_SECRET, read only in infra/config. Idempotent on the   ║
 * ║  event id, and an order only moves out of 'pending' once.                ║
 * ║                                                                          ║
 * ║  An archived order is handled on purpose: archiving only hides an order, ║
 * ║  so a late event still settles it (the money and the reserved stock must ║
 * ║  stay true). A payment that succeeds also clears `archivedAt`, so the    ║
 * ║  customer sees the order they were charged for; a failure leaves it      ║
 * ║  archived. Both are logged.                                              ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * @story Buy a product
 * @actor Payment provider
 */
import { z } from 'zod';
import { readBody } from '@skuldai/http-trigger/dist';
import { HttpError } from '@lib/httpError';
import { MAX_WEBHOOK_BODY_BYTES, SIGNATURE_HEADER, parseSignatureHeader } from '@lib/paymentSignature';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { Models } from '@type/common';
import type { IOrder } from '@type/order';

export const triggers = [{ type: 'http', method: 'POST', path: 'payments/webhook' }];

const PAYMENT_SUCCEEDED = 'payment_intent.succeeded';
const PAYMENT_FAILED = 'payment_intent.payment_failed';

// Other event types are acknowledged and ignored: answering 400 would make the provider retry them.
export const input = z.object({
    id: z.string().min(1).max(200),
    type: z.string().min(1).max(100),
    data: z.object({
        paymentIntentId: z.string().min(1).max(200),
        failureReason: z.string().max(500).optional(),
    }),
});

export const output = z.object({
    received: z.boolean(),
    duplicate: z.boolean(),
});

export default [
    readRawBody,
    verifySignature,
    parseEvent,
    claimEvent,
    applyPaymentEvent,
    markEventProcessed,
    formatAck,
];

type PaymentEventInput = z.infer<typeof input>;

async function readRawBody(data: {}, unsafe: Pick<Unsafe, 'req'>) {
    if (!unsafe.req) {
        throw new HttpError(400, 'missing request body');
    }
    return { ...data, rawBody: await readBody(unsafe.req, MAX_WEBHOOK_BODY_BYTES) };
}

function verifySignature(
    data: { headers?: Record<string, unknown>; rawBody: string },
    unsafe: Pick<Unsafe, 'config' | 'hashing' | 'log'>,
) {
    const secret = unsafe.config.paymentsWebhookSecret();
    if (!secret) {
        unsafe.log.error('payments webhook received but PAYMENTS_WEBHOOK_SECRET is not set');
        throw new HttpError(503, 'webhook is not configured');
    }

    const signature = parseSignatureHeader(data.headers?.[SIGNATURE_HEADER]);
    const expected = unsafe.hashing.hmacSha256(secret, data.rawBody);

    if (!signature || !unsafe.hashing.safeEqual(signature, expected)) {
        unsafe.log.warn('payments webhook signature mismatch');
        throw new HttpError(400, 'invalid signature');
    }

    return data;
}

function parseEvent(data: { rawBody: string }) {
    let body: unknown;
    try {
        body = JSON.parse(data.rawBody);
    } catch {
        throw new HttpError(400, 'Invalid JSON body');
    }
    return { ...data, event: parseInput(input, body) };
}

/**
 * Upserts the event by its id and reads what was there before. An event that was already
 * processed is a replay; one that was claimed but never finished is processed again.
 */
async function claimEvent(data: { event: PaymentEventInput }, unsafe: Pick<Unsafe, 'models' | 'clock'>) {
    const previous = await unsafe.models.PaymentEvent.findOneAndUpdate(
        { _id: data.event.id },
        {
            $setOnInsert: {
                type: data.event.type,
                paymentIntentId: data.event.data.paymentIntentId,
                receivedAt: unsafe.clock.date(),
                processedAt: null,
            },
        },
        { upsert: true, new: false },
    );

    return { ...data, duplicate: !!previous?.processedAt };
}

/**
 * Each update only matches an order still 'pending', so a concurrent replay cannot apply twice.
 * The order is read as it was BEFORE the update (`new: false`): that is how an archived one is told.
 */
async function applyPaymentEvent(
    data: { event: PaymentEventInput; duplicate: boolean },
    unsafe: Pick<Unsafe, 'models' | 'clock' | 'log'>,
) {
    const { type, data: payment } = data.event;
    if (data.duplicate || (type !== PAYMENT_SUCCEEDED && type !== PAYMENT_FAILED)) return data;

    const update = type === PAYMENT_SUCCEEDED
        ? { status: 'paid', paidAt: unsafe.clock.date() }
        : { status: 'failed', failureReason: payment.failureReason ?? 'payment failed' };
    const restore = type === PAYMENT_SUCCEEDED ? { archivedAt: null } : {};

    const order = await unsafe.models.Order.findOneAndUpdate(
        { paymentIntentId: payment.paymentIntentId, status: 'pending' },
        { $set: { ...update, ...restore } },
        { new: false },
    );

    if (!order) {
        unsafe.log.warn('payment event matched no pending order', { eventId: data.event.id, type });
        return data;
    }

    if (order.archivedAt) {
        unsafe.log.info('payment event settled an archived order', { eventId: data.event.id, type, restored: type === PAYMENT_SUCCEEDED });
    }
    if (type === PAYMENT_FAILED) {
        await releaseStock(order, unsafe.models);
    }

    return data;
}

/** Puts back the units checkout reserved for a failed order. A helper, not a step. */
async function releaseStock(order: IOrder, models: Models) {
    await Promise.all(order.lines.map((line) => models.Product.updateOne(
        { _id: line.productId },
        { $inc: { stock: line.quantity } },
    )));
}

async function markEventProcessed(data: { event: PaymentEventInput; duplicate: boolean }, unsafe: Pick<Unsafe, 'models' | 'clock'>) {
    if (!data.duplicate) {
        await unsafe.models.PaymentEvent.updateOne({ _id: data.event.id }, { $set: { processedAt: unsafe.clock.date() } });
    }
    return data;
}

function formatAck(data: { duplicate: boolean }) {
    return {
        response: { result: shapeOutput(output, { received: true, duplicate: data.duplicate }), success: true },
    };
}
