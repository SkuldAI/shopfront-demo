/**
 * Loads the signed-in customer's cart onto `data.cart` (a projection with line totals and the
 * subtotal). A customer who never added anything has an empty cart, not a 404.
 * Requires `data.customer` (written by requireSession).
 */
import { toCartResponse } from '@lib/shopResponse';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse } from '@type/customer';

export async function loadCart(data: { customer: CustomerResponse }, unsafe: Pick<Unsafe, 'models'>) {
    const cart = await unsafe.models.Cart.findOne({ customerId: data.customer._id });

    return { ...data, cart: toCartResponse(cart) };
}
