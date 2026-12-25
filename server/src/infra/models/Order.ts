import type mongoose from 'mongoose';
import type { IOrder } from '@type/order';

export const ORDER_STATUSES = ['pending', 'paid', 'failed'] as const;

export function buildOrderModel(mongoose: typeof import('mongoose')): mongoose.Model<IOrder> {
    const { Schema } = mongoose;

    if (mongoose.models.Order) {
        return mongoose.models.Order as mongoose.Model<IOrder>;
    }

    const orderLineSchema = new Schema({
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        unitPriceCents: { type: Number, required: true, min: 0 },
        quantity: { type: Number, required: true, min: 1 },
        lineTotalCents: { type: Number, required: true, min: 0 },
    }, { _id: false });

    const orderSchema = new Schema({
        customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
        status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
        lines: { type: [orderLineSchema], required: true },
        subtotalCents: { type: Number, required: true, min: 0 },
        shippingCents: { type: Number, required: true, min: 0 },
        taxCents: { type: Number, required: true, min: 0 },
        totalCents: { type: Number, required: true, min: 0 },
        discountCode: { type: String, default: null },
        discountCents: { type: Number, default: 0, min: 0 },
        currency: { type: String, default: 'USD' },
        paymentIntentId: { type: String, default: null },
        paidAt: { type: Date, default: null },
        failureReason: { type: String, default: null },
        archivedAt: { type: Date, default: null },
    }, { timestamps: true });

    // A customer's newest orders first; the webhook finds an order by its payment intent.
    orderSchema.index({ customerId: 1, createdAt: -1 });
    orderSchema.index({ paymentIntentId: 1 }, { unique: true, partialFilterExpression: { paymentIntentId: { $type: 'string' } } });

    return mongoose.model<IOrder>('Order', orderSchema);
}
