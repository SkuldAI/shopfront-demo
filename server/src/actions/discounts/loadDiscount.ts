/**
 * Loads the discount code the customer entered onto `data.discountRule`, after checking it can be
 * used now (active, started, not expired, redemptions left): otherwise 400 with a `code` in the
 * body (see `@lib/discount`). No `data.discountCode` → `discountRule: null`, nothing is read.
 *
 * The subtotal check (`discount_min_subtotal`) and the amount are left to the flow, with
 * `discountFor` from `@lib/discount`: the cart and checkout price their subtotal differently.
 */
import { assertDiscountUsable, toDiscountRule } from '@lib/discount';
import type { Unsafe } from '@infra/unsafe';

export async function loadDiscount(data: { discountCode?: string | null }, unsafe: Pick<Unsafe, 'models' | 'clock'>) {
    if (!data.discountCode) {
        return { ...data, discountRule: null };
    }

    const discount = await unsafe.models.Discount.findOne({ code: data.discountCode });
    const rule = assertDiscountUsable(discount ? toDiscountRule(discount) : null, data.discountCode, unsafe.clock.now());

    return { ...data, discountRule: rule };
}
