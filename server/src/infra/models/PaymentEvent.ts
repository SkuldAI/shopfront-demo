import type mongoose from 'mongoose';
import type { IPaymentEvent } from '@type/order';

export function buildPaymentEventModel(mongoose: typeof import('mongoose')): mongoose.Model<IPaymentEvent> {
    const { Schema } = mongoose;

    if (mongoose.models.PaymentEvent) {
        return mongoose.models.PaymentEvent as mongoose.Model<IPaymentEvent>;
    }

    // `_id` is the provider's event id, so a replayed delivery hits the same document.
    const paymentEventSchema = new Schema({
        _id: { type: String, required: true },
        type: { type: String, required: true },
        paymentIntentId: { type: String, required: true },
        receivedAt: { type: Date, required: true },
        processedAt: { type: Date, default: null },
    }, { collection: 'payment_events' });

    return mongoose.model<IPaymentEvent>('PaymentEvent', paymentEventSchema);
}
