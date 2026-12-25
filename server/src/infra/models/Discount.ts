import type mongoose from 'mongoose';
import type { IDiscount } from '@type/discount';

export const DISCOUNT_TYPES = ['percent', 'fixed'] as const;

export function buildDiscountModel(mongoose: typeof import('mongoose')): mongoose.Model<IDiscount> {
    const { Schema } = mongoose;

    if (mongoose.models.Discount) {
        return mongoose.models.Discount as mongoose.Model<IDiscount>;
    }

    const discountSchema = new Schema({
        // Looked up by the normalised (trimmed, upper-case) code the customer typed.
        code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 32 },
        type: { type: String, enum: DISCOUNT_TYPES, required: true },
        // percent: 1..100; fixed: integer cents.
        value: { type: Number, required: true, min: 1, validate: Number.isInteger },
        minSubtotalCents: { type: Number, default: 0, min: 0, validate: Number.isInteger },
        startsAt: { type: Date, default: null },
        expiresAt: { type: Date, default: null },
        active: { type: Boolean, default: true },
        maxRedemptions: { type: Number, default: null, min: 1 },
        redemptions: { type: Number, default: 0, min: 0 },
    }, { timestamps: true });

    discountSchema.path('value').validate(function percentAtMost100(this: { type?: string }, value: number) {
        return this.type !== 'percent' || value <= 100;
    }, 'a percent discount is at most 100');

    return mongoose.model<IDiscount>('Discount', discountSchema);
}
