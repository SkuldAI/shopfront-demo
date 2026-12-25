import type { Document, Types } from 'mongoose';
import type { AppliedDiscount } from './discount';

export type OrderStatus = 'pending' | 'paid' | 'failed';

export interface IOrderLine {
    productId: Types.ObjectId;
    name: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
}

export interface IOrder extends Document {
    _id: Types.ObjectId;
    customerId: Types.ObjectId;
    status: OrderStatus;
    lines: IOrderLine[];
    subtotalCents: number;
    shippingCents: number;
    taxCents: number;
    /** subtotal + shipping + tax - discountCents. */
    totalCents: number;
    /** The discount code applied at checkout (upper-case), or null. */
    discountCode: string | null;
    /** Integer cents the code took off; 0 without a code. */
    discountCents: number;
    currency: string;
    paymentIntentId: string | null;
    paidAt: Date | null;
    failureReason: string | null;
    /** When the customer archived the order (it leaves their default list), or null. Orders are never deleted. */
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

/** One processed payment-provider webhook event. `_id` is the provider's event id. */
export interface IPaymentEvent extends Document<string> {
    _id: string;
    type: string;
    paymentIntentId: string;
    receivedAt: Date;
    processedAt: Date | null;
}

export interface OrderLineResponse {
    productId: string;
    name: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
}

/** Shape returned to the client — never the raw document. */
export interface OrderResponse {
    _id: string;
    status: OrderStatus;
    lines: OrderLineResponse[];
    subtotalCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
    /** The code and the cents it took off, or null when the order had no discount. */
    discount: AppliedDiscount | null;
    currency: string;
    paymentIntentId: string | null;
    paidAt: string | null;
    createdAt: string;
    /** ISO date the customer archived the order, or null while it is in their list. */
    archivedAt: string | null;
}

/** What the `payments` port answers when checkout asks for a payment intent. */
export interface PaymentIntent {
    id: string;
    clientSecret: string;
    status: string;
}
