import type { Document, Types } from 'mongoose';

export interface IProduct extends Document {
    _id: Types.ObjectId;
    sku: string;
    name: string;
    description: string;
    category: string;
    /** Integer cents. */
    priceCents: number;
    currency: string;
    /** Units on hand; checkout reserves by decrementing it. */
    stock: number;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
}

/** Shape returned to the client — never the raw document. */
export interface ProductResponse {
    _id: string;
    sku: string;
    name: string;
    description: string;
    category: string;
    priceCents: number;
    currency: string;
    stock: number;
    inStock: boolean;
}
