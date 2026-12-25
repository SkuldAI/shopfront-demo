/**
 * Applies a discount code entered at the checkout, so the order summary shows the discount.
 *
 * ACTIONS:
 *   • previewDiscountOnServer   server flow `cart/get_cart` with the code (timeout 8 s; on any
 *                               error but an abort: explainDiscountFailure, which ends the flow)
 *   • showDiscountApplied       cache: the priced cart; store: the applied code; toast
 *
 * @remarks Emitted by `DiscountCodeForm` on the checkout. Concurrency `latest`. The code is only
 * redeemed when the order is placed (`checkout/place_order`).
 *
 * @story Buy a product #5
 * @actor Customer
 * @screen Checkout (/checkout)
 *
 * @tag feature:checkout
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainDiscountFailure } from '@/actions/cart/explainDiscountFailure';
import { previewDiscountOnServer } from '@/actions/cart/previewDiscountOnServer';
import { showDiscountApplied } from '@/actions/cart/showDiscountApplied';
import { MAX_DISCOUNT_CODE_LENGTH } from '@/lib/discount';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'checkout.apply-discount', concurrency: 'latest' }];

export const input = z.object({
  code: z.string().trim().min(1).max(MAX_DISCOUNT_CODE_LENGTH).describe('Discount code as typed; case does not matter.'),
});

export default [
  withFallback(withTimeout(previewDiscountOnServer as Action, { ms: 8000 }), explainDiscountFailure as Action, { fallbackOn: isNotAbort }),
  showDiscountApplied,
];
