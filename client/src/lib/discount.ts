/** Pure helpers for discount codes: the client side of server/src/lib/discount.ts. */

/** The server's limit (`MAX_DISCOUNT_CODE_LENGTH`): a longer code is rejected before it is sent. */
export const MAX_DISCOUNT_CODE_LENGTH = 32;

/** The `code` a rejected discount code is answered with, mapped to its i18n key. */
const DISCOUNT_ERROR_KEYS: Record<string, string> = {
  discount_invalid: 'discount.errors.invalid',
  discount_not_yet_valid: 'discount.errors.notYetValid',
  discount_expired: 'discount.errors.expired',
  discount_exhausted: 'discount.errors.exhausted',
  discount_min_subtotal: 'discount.errors.minSubtotal',
};

/** Codes are case-insensitive: trimmed and upper-cased, as the server stores them. */
export function normalizeDiscountCode(code: string): string {
  return code.trim().toUpperCase();
}

/** True when `code` is one of the server's discount rejections. */
export function isDiscountError(code: string | undefined): boolean {
  return !!code && Object.prototype.hasOwnProperty.call(DISCOUNT_ERROR_KEYS, code);
}

/** The i18n key that explains a failed discount code; a generic one for any other failure. */
export function discountErrorKey(code: string | undefined): string {
  return (isDiscountError(code) && DISCOUNT_ERROR_KEYS[code as string]) || 'discount.errors.failed';
}
