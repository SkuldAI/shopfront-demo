/**
 * The `payments` port: creates a payment intent for an order.
 *
 * This is the sandbox provider. It answers locally (no network), with ids shaped like a real
 * provider's, so checkout and the webhook can be exercised end to end in development. A real
 * provider SDK is wired in here and nowhere else: actions only see `createIntent`.
 *
 * The provider later reports the outcome to `POST /api/payments/webhook`, signed with
 * PAYMENTS_WEBHOOK_SECRET (see `config.paymentsWebhookSecret`).
 */
import { randomBytes, randomUUID } from 'node:crypto';
import type { PaymentIntent } from '@type/order';

export interface CreateIntentRequest {
    orderId: string;
    amountCents: number;
    currency: string;
}

export async function createSandboxIntent(request: CreateIntentRequest): Promise<PaymentIntent> {
    if (!Number.isInteger(request.amountCents) || request.amountCents <= 0) {
        throw new Error('payment amount must be a positive integer number of cents');
    }
    const id = `pi_${randomUUID().replace(/-/g, '')}`;
    return {
        id,
        clientSecret: `${id}_secret_${randomBytes(12).toString('base64url')}`,
        status: 'requires_payment_method',
    };
}
