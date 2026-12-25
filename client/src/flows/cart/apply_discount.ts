/**
 * Applies a discount code to the cart: the server prices the cart with it, nothing is redeemed.
 *
 * ACTIONS:
 *   • previewDiscountOnServer   server flow `cart/get_cart` with the code (timeout 8 s; on any
 *                               error but an abort: explainDiscountFailure, which ends the flow)
 *   • showDiscountApplied       cache: the priced cart; store: the applied code; toast
 *
 * @remarks Emitted by `DiscountCodeForm` on the cart. Concurrency `latest`: a newer code aborts
 * the preview in flight. A rejected code leaves the code applied before in place.
 *
 * @story Manage the cart #2
 * @actor Customer
 * @screen Cart (/cart)
 *
 * @tag feature:cart
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainDiscountFailure } from '@/actions/cart/explainDiscountFailure';
import { previewDiscountOnServer } from '@/actions/cart/previewDiscountOnServer';
import { showDiscountApplied } from '@/actions/cart/showDiscountApplied';
import { MAX_DISCOUNT_CODE_LENGTH } from '@/lib/discount';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'cart.apply-discount', concurrency: 'latest' }];

export const input = z.object({
  code: z.string().trim().min(1).max(MAX_DISCOUNT_CODE_LENGTH).describe('Discount code as typed; case does not matter.'),
});

export default [
  withFallback(withTimeout(previewDiscountOnServer as Action, { ms: 8000 }), explainDiscountFailure as Action, { fallbackOn: isNotAbort }),
  showDiscountApplied,
];
