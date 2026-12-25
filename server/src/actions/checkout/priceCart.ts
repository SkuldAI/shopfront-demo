/**
 * Checkout step: the customer's cart at today's catalogue prices.
 *
 * Cart lines remember the price seen when they were added; an order must charge the current one.
 * Each line comes back with the current price, its line total, whether the product is still
 * sold, and the stock on hand, for validateCart and reserveStock to decide on.
 * Requires `data.cart` (written by loadCart, the step before it in the flow).
 */
import { lineTotalCents } from '@lib/money';
import type { PricedLine } from '@lib/money';
import type { Unsafe } from '@infra/unsafe';
import type { CartResponse } from '@type/cart';

export interface CheckoutLine extends PricedLine {
    available: boolean;
    stock: number;
}

export async function priceCart(data: { cart: CartResponse }, unsafe: Pick<Unsafe, 'models'>) {
    const ids = data.cart.items.map((item) => item.productId);
    const products = ids.length ? await unsafe.models.Product.find({ _id: { $in: ids } }) : [];
    const byId = new Map(products.map((product) => [product._id.toString(), product]));

    const lines: CheckoutLine[] = data.cart.items.map((item) => {
        const product = byId.get(item.productId);
        const unitPriceCents = product?.priceCents ?? item.unitPriceCents;
        return {
            productId: item.productId,
            name: product?.name ?? item.name,
            unitPriceCents,
            quantity: item.quantity,
            lineTotalCents: lineTotalCents(unitPriceCents, item.quantity),
            available: !!product?.active,
            stock: product?.stock ?? 0,
        };
    });

    return { ...data, lines };
}
