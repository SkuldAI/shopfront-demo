import type { Document, Types } from 'mongoose';

/** A cart line keeps the name and unit price seen when it was added; checkout re-prices. */
export interface ICartItem {
    productId: Types.ObjectId;
    name: string;
    unitPriceCents: number;
    quantity: number;
}

export interface ICart extends Document {
    _id: Types.ObjectId;
    customerId: Types.ObjectId;
    items: ICartItem[];
    createdAt: Date;
    updatedAt: Date;
}

export interface CartLineResponse {
    productId: string;
    name: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
}

/** Shape returned to the client — never the raw document. */
export interface CartResponse {
    items: CartLineResponse[];
    itemCount: number;
    subtotalCents: number;
    currency: string;
}
