/**
 * Discount codes (pure). All money is integer cents. A discount never exceeds the subtotal, so a
 * total that takes it off is never negative.
 */
import { HttpError } from '@lib/httpError';
import type { AppliedDiscount, DiscountRule, IDiscount } from '@type/discount';

/** Longest code a customer may type. */
export const MAX_DISCOUNT_CODE_LENGTH = 32;

/** The `code` a rejected discount answers with, next to its 400. */
export type DiscountErrorCode =
    | 'discount_invalid'
    | 'discount_not_yet_valid'
    | 'discount_expired'
    | 'discount_exhausted'
    | 'discount_min_subtotal';

/** Codes are matched trimmed and upper-case ("welcome10 " finds WELCOME10). */
export function normalizeDiscountCode(code: string): string {
    return code.trim().toUpperCase();
}

/** 400 with a JSON body `{ result: <message>, code, success: false }` the client can switch on. */
export function discountHttpError(code: DiscountErrorCode, message: string): HttpError {
    return new HttpError(400, message, { response: { result: message, code, success: false } });
}

/** "$25.00" from 2500. */
export function formatCents(cents: number): string {
    return `$${(cents / 100).toFixed(2)}`;
}

const isoOrNull = (value: Date | string | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

export function toDiscountRule(discount: IDiscount): DiscountRule {
    return {
        _id: discount._id.toString(),
        code: discount.code,
        type: discount.type,
        value: discount.value,
        minSubtotalCents: discount.minSubtotalCents ?? 0,
        startsAt: isoOrNull(discount.startsAt),
        expiresAt: isoOrNull(discount.expiresAt),
        active: discount.active,
        maxRedemptions: discount.maxRedemptions ?? null,
        redemptions: discount.redemptions ?? 0,
    };
}

/**
 * Throws the 400 for a code that cannot be used at `nowMs`, whatever the cart holds: unknown or
 * switched off (`discount_invalid`, so an inactive code looks unknown), before `startsAt`, at or
 * after `expiresAt`, or with every redemption used.
 */
export function assertDiscountUsable(rule: DiscountRule | null, code: string, nowMs: number): DiscountRule {
    if (!rule || !rule.active) {
        throw discountHttpError('discount_invalid', `discount code ${code} is not valid`);
    }
    if (rule.startsAt && nowMs < Date.parse(rule.startsAt)) {
        throw discountHttpError('discount_not_yet_valid', `discount code ${rule.code} is not valid yet`);
    }
    if (rule.expiresAt && nowMs >= Date.parse(rule.expiresAt)) {
        throw discountHttpError('discount_expired', `discount code ${rule.code} has expired`);
    }
    if (rule.maxRedemptions !== null && rule.redemptions >= rule.maxRedemptions) {
        throw discountHttpError('discount_exhausted', `discount code ${rule.code} has been used up`);
    }
    return rule;
}

/**
 * Cents off `subtotalCents`: a percentage rounded down to the cent, or a fixed amount, never more
 * than the subtotal. Throws `discount_min_subtotal` below the code's minimum.
 */
export function discountFor(rule: DiscountRule, subtotalCents: number): AppliedDiscount {
    if (subtotalCents < rule.minSubtotalCents) {
        throw discountHttpError(
            'discount_min_subtotal',
            `discount code ${rule.code} needs a subtotal of at least ${formatCents(rule.minSubtotalCents)}`,
        );
    }
    const raw = rule.type === 'percent' ? Math.floor((subtotalCents * rule.value) / 100) : rule.value;
    return { code: rule.code, amountCents: Math.max(0, Math.min(raw, subtotalCents)) };
}

/**
 * The order totals with the discount taken off the total. Shipping and tax stay as computed on the
 * undiscounted subtotal. The amount is capped at the subtotal again here, so the total never drops
 * below shipping + tax and is never negative.
 */
export function discountedTotals<T extends { subtotalCents: number; totalCents: number }>(totals: T, discount: AppliedDiscount | null): T {
    if (!discount) return totals;
    const amount = Math.max(0, Math.min(discount.amountCents, totals.subtotalCents));
    return { ...totals, totalCents: Math.max(0, totals.totalCents - amount) };
}
