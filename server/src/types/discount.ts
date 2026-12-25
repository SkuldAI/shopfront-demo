import type { Document, Types } from 'mongoose';

/** `percent`: `value` is a whole percentage (10 = 10 %). `fixed`: `value` is integer cents off. */
export type DiscountType = 'percent' | 'fixed';

/** A discount code customers enter at checkout. `code` is stored upper-case and is unique. */
export interface IDiscount extends Document {
    _id: Types.ObjectId;
    code: string;
    type: DiscountType;
    value: number;
    /** The cart subtotal (integer cents) the code needs; 0 = no minimum. */
    minSubtotalCents: number;
    startsAt: Date | null;
    expiresAt: Date | null;
    active: boolean;
    /** null = unlimited. */
    maxRedemptions: number | null;
    /** Checkouts that used the code. */
    redemptions: number;
    createdAt: Date;
    updatedAt: Date;
}

/** A discount code as the flows see it: a JSON-safe projection, dates as ISO strings. */
export interface DiscountRule {
    _id: string;
    code: string;
    type: DiscountType;
    value: number;
    minSubtotalCents: number;
    startsAt: string | null;
    expiresAt: string | null;
    active: boolean;
    maxRedemptions: number | null;
    redemptions: number;
}

/** The discount a cart or an order gets: the code and the integer cents taken off. */
export interface AppliedDiscount {
    code: string;
    amountCents: number;
}
