/** lib/discount: pure discount-code rules and math (integer cents). */
import {
    assertDiscountUsable, discountFor, discountHttpError, discountedTotals, formatCents, normalizeDiscountCode, toDiscountRule,
} from '@lib/discount';
import { orderTotals } from '@lib/money';
import type { DiscountRule, IDiscount } from '@type/discount';

const NOW = Date.parse('2024-01-02T03:04:05.000Z');

const rule = (fields: Partial<DiscountRule> = {}): DiscountRule => ({
    _id: 'd'.repeat(24), code: 'WELCOME10', type: 'percent', value: 10, minSubtotalCents: 0,
    startsAt: null, expiresAt: null, active: true, maxRedemptions: null, redemptions: 0, ...fields,
});

const rejection = (fn: () => unknown) => {
    try { fn(); } catch (error) { return error as { status: number; description: string; response: any }; }
    throw new Error('expected a throw');
};

describe('normalizeDiscountCode / formatCents', () => {
    it('trims and upper-cases', () => {
        expect(normalizeDiscountCode('  welcome10 ')).toBe('WELCOME10');
    });
    it('formats cents as dollars', () => {
        expect(formatCents(2500)).toBe('$25.00');
        expect(formatCents(5)).toBe('$0.05');
    });
});

describe('discountHttpError', () => {
    it('is a 400 whose JSON body carries the code', () => {
        const error = discountHttpError('discount_expired', 'gone');
        expect(error).toMatchObject({ status: 400, description: 'gone', response: { result: 'gone', code: 'discount_expired', success: false } });
    });
});

describe('toDiscountRule', () => {
    it('projects dates to ISO strings and defaults the optional counters', () => {
        const doc = {
            _id: { toString: () => 'e'.repeat(24) }, code: 'SAVE5', type: 'fixed', value: 500, active: true,
            startsAt: new Date('2024-01-01T00:00:00Z'), expiresAt: null,
        } as unknown as IDiscount;
        expect(toDiscountRule(doc)).toEqual({
            _id: 'e'.repeat(24), code: 'SAVE5', type: 'fixed', value: 500, minSubtotalCents: 0,
            startsAt: '2024-01-01T00:00:00.000Z', expiresAt: null, active: true, maxRedemptions: null, redemptions: 0,
        });
    });
});

describe('assertDiscountUsable', () => {
    it('passes a usable code through', () => {
        const usable = rule({ startsAt: '2024-01-01T00:00:00.000Z', expiresAt: '2024-02-01T00:00:00.000Z', maxRedemptions: 5, redemptions: 4 });
        expect(assertDiscountUsable(usable, 'WELCOME10', NOW)).toBe(usable);
    });

    it('answers discount_invalid for an unknown or switched-off code, without saying which', () => {
        const unknown = rejection(() => assertDiscountUsable(null, 'NOPE', NOW));
        const inactive = rejection(() => assertDiscountUsable(rule({ active: false }), 'WELCOME10', NOW));
        expect(unknown).toMatchObject({ status: 400, response: { code: 'discount_invalid' } });
        expect(inactive).toMatchObject({ status: 400, response: { code: 'discount_invalid' } });
        expect(inactive.description).toBe('discount code WELCOME10 is not valid');
    });

    it('answers discount_not_yet_valid before startsAt', () => {
        const error = rejection(() => assertDiscountUsable(rule({ startsAt: '2024-01-02T03:04:06.000Z' }), 'WELCOME10', NOW));
        expect(error.response.code).toBe('discount_not_yet_valid');
    });

    it('answers discount_expired at and after expiresAt', () => {
        const atExpiry = rejection(() => assertDiscountUsable(rule({ expiresAt: '2024-01-02T03:04:05.000Z' }), 'WELCOME10', NOW));
        expect(atExpiry.response.code).toBe('discount_expired');
        expect(assertDiscountUsable(rule({ expiresAt: '2024-01-02T03:04:05.001Z' }), 'WELCOME10', NOW).code).toBe('WELCOME10');
    });

    it('answers discount_exhausted when every redemption is used', () => {
        const error = rejection(() => assertDiscountUsable(rule({ maxRedemptions: 3, redemptions: 3 }), 'WELCOME10', NOW));
        expect(error.response.code).toBe('discount_exhausted');
    });
});

describe('discountFor', () => {
    it('takes a percentage off, rounded down to the cent', () => {
        expect(discountFor(rule({ value: 10 }), 6000)).toEqual({ code: 'WELCOME10', amountCents: 600 });
        expect(discountFor(rule({ value: 15 }), 999)).toEqual({ code: 'WELCOME10', amountCents: 149 }); // 149.85
    });

    it('takes a fixed amount off', () => {
        expect(discountFor(rule({ code: 'SAVE5', type: 'fixed', value: 500 }), 6000)).toEqual({ code: 'SAVE5', amountCents: 500 });
    });

    it('never takes off more than the subtotal', () => {
        expect(discountFor(rule({ type: 'fixed', value: 10_000 }), 1800).amountCents).toBe(1800);
        expect(discountFor(rule({ value: 100 }), 1800).amountCents).toBe(1800);
    });

    it('answers discount_min_subtotal below the minimum, and applies at exactly the minimum', () => {
        const error = rejection(() => discountFor(rule({ minSubtotalCents: 2500 }), 2499));
        expect(error).toMatchObject({ status: 400, response: { code: 'discount_min_subtotal' } });
        expect(error.description).toBe('discount code WELCOME10 needs a subtotal of at least $25.00');
        expect(discountFor(rule({ minSubtotalCents: 2500 }), 2500).amountCents).toBe(250);
    });
});

describe('discountedTotals', () => {
    it('leaves the totals alone without a discount', () => {
        const totals = orderTotals([{ lineTotalCents: 6000 }]);
        expect(discountedTotals(totals, null)).toBe(totals);
    });

    it('takes the discount off the total only', () => {
        expect(discountedTotals(orderTotals([{ lineTotalCents: 6000 }]), { code: 'X', amountCents: 600 }))
            .toEqual({ subtotalCents: 6000, shippingCents: 0, taxCents: 495, totalCents: 5895 });
    });

    it('caps at the subtotal, so the total never goes below shipping + tax (never negative)', () => {
        const totals = discountedTotals(orderTotals([{ lineTotalCents: 1800 }]), { code: 'X', amountCents: 99_999 });
        expect(totals).toEqual({ subtotalCents: 1800, shippingCents: 599, taxCents: 149, totalCents: 748 });
        expect(discountedTotals({ subtotalCents: 0, totalCents: 0 }, { code: 'X', amountCents: 500 }).totalCents).toBe(0);
    });
});
