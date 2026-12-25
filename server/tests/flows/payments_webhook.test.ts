/** payments/webhook: HMAC over the raw body, order paid / failed, idempotent on the event id. */
import webhook, * as webhookFlow from '../../src/flows/payments/webhook';
import { hmacSha256 } from '@infra/hashing';
import { NOW, WEBHOOK_SECRET } from '../support/fakes';
import { fakeShop, newId, shopFlows } from '../support/shopFakes';

const sign = (raw: string, secret = WEBHOOK_SECRET) => `sha256=${hmacSha256(secret, raw)}`;

function build(secret: string | null = WEBHOOK_SECRET) {
    const shop = fakeShop();
    const mug = shop.addProduct({ name: 'Ceramic mug', stock: 3 });
    const order = { _id: newId(), customerId: newId(), status: 'pending', paymentIntentId: 'pi_1', paidAt: null, failureReason: null, lines: [{ productId: mug._id, name: 'Ceramic mug', unitPriceCents: 1800, quantity: 2, lineTotalCents: 3600 }] };
    shop.orders.docs.push(order);
    const { ports, run } = shopFlows(shop, { 'payments/webhook': webhook }, { config: { paymentsWebhookSecret: jest.fn(() => secret) } });
    const deliver = (event: unknown, signature?: string) => {
        const raw = JSON.stringify(event);
        return run('payments/webhook', { raw, headers: { 'x-payment-signature': signature ?? sign(raw) } });
    };
    return { shop, mug, order, ports, deliver };
}

const succeeded = (id = 'evt_1') => ({ id, type: 'payment_intent.succeeded', data: { paymentIntentId: 'pi_1' } });
const failed = (id = 'evt_2') => ({ id, type: 'payment_intent.payment_failed', data: { paymentIntentId: 'pi_1', failureReason: 'card declined' } });

describe('payments/webhook', () => {
    it('declares POST /api/payments/webhook', () => {
        expect(webhookFlow.triggers).toEqual([{ type: 'http', method: 'POST', path: 'payments/webhook' }]);
    });

    it('marks the pending order paid and records the event', async () => {
        const { shop, order, deliver } = build();
        const out = await deliver(succeeded());

        expect(out.response).toEqual({ result: { received: true, duplicate: false }, success: true });
        expect(order.status).toBe('paid');
        expect(new Date(order.paidAt as any).toISOString()).toBe(NOW.toISOString());
        expect(shop.paymentEvents.docs[0]).toMatchObject({ _id: 'evt_1', type: 'payment_intent.succeeded' });
        expect(new Date(shop.paymentEvents.docs[0]!.processedAt).toISOString()).toBe(NOW.toISOString());
    });

    it.each([
        ['a wrong signature', (raw: string) => sign(raw, 'some-other-secret')],
        ['a missing signature', () => ''],
        ['a malformed signature', () => 'sha256=nope'],
    ])('answers 400 for %s and changes nothing', async (_name, signatureFor) => {
        const { shop, order, deliver } = build();
        const event = succeeded();
        await expect(deliver(event, signatureFor(JSON.stringify(event)))).rejects.toMatchObject({ status: 400, description: 'invalid signature' });
        expect(order.status).toBe('pending');
        expect(shop.paymentEvents.docs).toHaveLength(0);
    });

    it('answers 400 when the body was changed after signing', async () => {
        const { order, deliver } = build();
        const signedFor = JSON.stringify(failed());
        await expect(deliver(succeeded(), sign(signedFor))).rejects.toMatchObject({ status: 400 });
        expect(order.status).toBe('pending');
    });

    it('answers 503 when no secret is configured', async () => {
        await expect(build(null).deliver(succeeded())).rejects.toMatchObject({ status: 503 });
    });

    it('acknowledges a replayed event as a duplicate and does not update again', async () => {
        const { shop, order, deliver } = build();
        await deliver(succeeded());
        const paidAt = order.paidAt;

        const replay = await deliver(succeeded());

        expect(replay.response.result).toEqual({ received: true, duplicate: true });
        expect(shop.orders.model.findOneAndUpdate).toHaveBeenCalledTimes(1);
        expect(order.paidAt).toBe(paidAt);
        expect(shop.paymentEvents.docs).toHaveLength(1);
    });

    it('marks the order failed and puts the reserved stock back, once', async () => {
        const { mug, order, deliver } = build();
        await deliver(failed());
        await deliver(failed());

        expect(order).toMatchObject({ status: 'failed', failureReason: 'card declined' });
        expect(mug.stock).toBe(5);
    });

    it('never moves an order that is no longer pending (a late failure after payment)', async () => {
        const { mug, order, deliver } = build();
        await deliver(succeeded('evt_1'));
        await deliver(failed('evt_9'));

        expect(order.status).toBe('paid');
        expect(mug.stock).toBe(3);
    });

    it('settles an archived order that a late payment reaches, and brings it back into the customer\'s list', async () => {
        const { order, ports, deliver } = build();
        (order as any).archivedAt = NOW;

        const out = await deliver(succeeded());

        expect(out.response.result).toEqual({ received: true, duplicate: false });
        expect(order.status).not.toBe('pending');
        expect((order as any).archivedAt).toBeNull();
        expect(ports.log.info).toHaveBeenCalledWith('payment event settled an archived order', { eventId: 'evt_1', type: 'payment_intent.succeeded', restored: true });
    });

    it('a late failure on an archived order still puts the stock back, and the order stays archived', async () => {
        const { mug, order, ports, deliver } = build();
        (order as any).archivedAt = NOW;

        await deliver(failed());

        expect(order).toMatchObject({ status: 'failed', failureReason: 'card declined' });
        expect(mug.stock).toBe(5);
        expect(new Date((order as any).archivedAt).toISOString()).toBe(NOW.toISOString());
        expect(ports.log.info).toHaveBeenCalledWith('payment event settled an archived order', { eventId: 'evt_2', type: 'payment_intent.payment_failed', restored: false });
    });

    it('says nothing about archiving for an order that is not archived', async () => {
        const { ports, deliver } = build();
        await deliver(succeeded());
        expect(ports.log.info).not.toHaveBeenCalledWith('payment event settled an archived order', expect.anything());
    });

    it('acknowledges other event types without touching orders, and answers 400 for a malformed event', async () => {
        const { order, deliver } = build();
        const out = await deliver({ id: 'evt_3', type: 'charge.refund.updated', data: { paymentIntentId: 'pi_1' } });
        expect(out.response.result).toEqual({ received: true, duplicate: false });
        expect(order.status).toBe('pending');

        await expect(deliver({ id: 'evt_4', type: 'payment_intent.succeeded' })).rejects.toMatchObject({ status: 400, description: expect.stringMatching(/data/) });
    });
});
