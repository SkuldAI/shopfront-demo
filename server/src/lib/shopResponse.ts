/**
 * Projection helpers for the shop (pure). Mongoose documents cannot travel on `data` (the
 * framework JSON-round-trips it between actions), so every shop flow projects first.
 */
import { CURRENCY, lineTotalCents, subtotalCents } from '@lib/money';
import type { CartResponse, ICart } from '@type/cart';
import type { CustomerResponse, ICustomer } from '@type/customer';
import type { IOrder, OrderResponse } from '@type/order';
import type { IProduct, ProductResponse } from '@type/product';

const iso = (value: Date | string): string => new Date(value).toISOString();

export function toCustomerResponse(customer: ICustomer): CustomerResponse {
    return { _id: customer._id.toString(), email: customer.email, name: customer.name ?? null };
}

export function toProductResponse(product: IProduct): ProductResponse {
    return {
        _id: product._id.toString(),
        sku: product.sku,
        name: product.name,
        description: product.description ?? '',
        category: product.category,
        priceCents: product.priceCents,
        currency: product.currency ?? CURRENCY,
        stock: product.stock,
        inStock: product.active && product.stock > 0,
    };
}

/** A customer without a cart document has an empty cart. */
export function toCartResponse(cart: ICart | null): CartResponse {
    const items = (cart?.items ?? []).map((item) => ({
        productId: item.productId.toString(),
        name: item.name,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        lineTotalCents: lineTotalCents(item.unitPriceCents, item.quantity),
    }));
    return {
        items,
        itemCount: items.reduce((count, item) => count + item.quantity, 0),
        subtotalCents: subtotalCents(items),
        currency: CURRENCY,
    };
}

export function toOrderResponse(order: IOrder): OrderResponse {
    return {
        _id: order._id.toString(),
        status: order.status,
        lines: order.lines.map((line) => ({
            productId: line.productId.toString(),
            name: line.name,
            unitPriceCents: line.unitPriceCents,
            quantity: line.quantity,
            lineTotalCents: line.lineTotalCents,
        })),
        subtotalCents: order.subtotalCents,
        shippingCents: order.shippingCents,
        taxCents: order.taxCents,
        totalCents: order.totalCents,
        // Orders placed before discount codes have neither field.
        discount: order.discountCode ? { code: order.discountCode, amountCents: order.discountCents ?? 0 } : null,
        currency: order.currency ?? CURRENCY,
        paymentIntentId: order.paymentIntentId ?? null,
        paidAt: order.paidAt ? iso(order.paidAt) : null,
        createdAt: iso(order.createdAt),
        // Orders stored before archiving have no such field.
        archivedAt: order.archivedAt ? iso(order.archivedAt) : null,
    };
}
