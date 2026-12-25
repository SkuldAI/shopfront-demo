/**
 * Shop pricing (pure). All money is integer cents; nothing here ever sees a float price.
 */
export const CURRENCY = 'USD';

/** Orders at or above this subtotal ship free. */
export const FREE_SHIPPING_THRESHOLD_CENTS = 5000;
export const FLAT_SHIPPING_CENTS = 599;

/** Sales tax on the subtotal (not on shipping), in basis points: 825 = 8.25 %. */
export const TAX_RATE_BASIS_POINTS = 825;

export interface PricedLine {
    productId: string;
    name: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
}

export interface OrderTotals {
    subtotalCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
}

export function lineTotalCents(unitPriceCents: number, quantity: number): number {
    return unitPriceCents * quantity;
}

export function subtotalCents(lines: ReadonlyArray<{ lineTotalCents: number }>): number {
    return lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
}

export function shippingCents(subtotal: number): number {
    if (subtotal === 0) return 0;
    return subtotal >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : FLAT_SHIPPING_CENTS;
}

/** Rounded half up to the cent. */
export function taxCents(subtotal: number, rateBasisPoints: number = TAX_RATE_BASIS_POINTS): number {
    return Math.round((subtotal * rateBasisPoints) / 10000);
}

export function orderTotals(lines: ReadonlyArray<{ lineTotalCents: number }>): OrderTotals {
    const subtotal = subtotalCents(lines);
    const shipping = shippingCents(subtotal);
    const tax = taxCents(subtotal);
    return { subtotalCents: subtotal, shippingCents: shipping, taxCents: tax, totalCents: subtotal + shipping + tax };
}
