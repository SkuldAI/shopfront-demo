import { FLAT_SHIPPING_CENTS, FREE_SHIPPING_THRESHOLD_CENTS, orderTotals, shippingCents, taxCents } from '@lib/money';
import { bearerToken, normalizeEmail } from '@lib/customerAuth';
import { escapeRegExp, pageOf, skipFor } from '@lib/paging';
import { parseSignatureHeader } from '@lib/paymentSignature';
import { toCartResponse, toOrderResponse, toProductResponse } from '@lib/shopResponse';
import { NOW, oid } from '../support/fakes';

describe('lib/money', () => {
    it('charges flat shipping below the threshold, none at or above it, none on an empty cart', () => {
        expect(shippingCents(0)).toBe(0);
        expect(shippingCents(FREE_SHIPPING_THRESHOLD_CENTS - 1)).toBe(FLAT_SHIPPING_CENTS);
        expect(shippingCents(FREE_SHIPPING_THRESHOLD_CENTS)).toBe(0);
    });

    it('rounds tax half up to the cent (8.25 %)', () => {
        expect(taxCents(1000)).toBe(83); // 82.5
        expect(taxCents(1800)).toBe(149); // 148.5
        expect(taxCents(0)).toBe(0);
    });

    it('totals integer cents: subtotal + shipping + tax', () => {
        const totals = orderTotals([{ lineTotalCents: 3600 }, { lineTotalCents: 1200 }]);
        expect(totals).toEqual({ subtotalCents: 4800, shippingCents: 599, taxCents: 396, totalCents: 5795 });
        expect(Object.values(totals).every(Number.isInteger)).toBe(true);
    });
});

describe('lib/customerAuth', () => {
    it('reads only a Bearer header', () => {
        expect(bearerToken('Bearer abc ')).toBe('abc');
        expect(bearerToken('Basic abc')).toBeUndefined();
        expect(bearerToken('Bearer ')).toBeUndefined();
        expect(bearerToken(undefined)).toBeUndefined();
    });

    it('normalizes emails', () => {
        expect(normalizeEmail('  Sam@Example.COM ')).toBe('sam@example.com');
    });
});

describe('lib/paging', () => {
    it('computes skip and page counts', () => {
        expect(skipFor(3, 20)).toBe(40);
        expect(pageOf(2, 20, 41)).toEqual({ page: 2, limit: 20, total: 41, pages: 3 });
    });

    it('escapes regex metacharacters in search text', () => {
        expect(new RegExp(escapeRegExp('mug (large)+')).test('mug (large)+')).toBe(true);
        expect(escapeRegExp('.*')).toBe('\\.\\*');
    });
});

describe('lib/paymentSignature', () => {
    it('accepts only sha256=<64 hex>', () => {
        const hex = 'a'.repeat(64);
        expect(parseSignatureHeader(`sha256=${hex.toUpperCase()}`)).toBe(hex);
        expect(parseSignatureHeader([`sha256=${hex}`])).toBe(hex);
        expect(parseSignatureHeader(hex)).toBeUndefined();
        expect(parseSignatureHeader('sha256=xyz')).toBeUndefined();
        expect(parseSignatureHeader(undefined)).toBeUndefined();
    });
});

describe('lib/shopResponse', () => {
    it('projects an empty cart when there is no cart document', () => {
        expect(toCartResponse(null)).toEqual({ items: [], itemCount: 0, subtotalCents: 0, currency: 'USD' });
    });

    it('computes line totals, item count and subtotal for a cart', () => {
        const cart = { items: [
            { productId: oid('1'.repeat(24)), name: 'Ceramic mug', unitPriceCents: 1800, quantity: 2 },
            { productId: oid('2'.repeat(24)), name: 'Canvas tote bag', unitPriceCents: 2400, quantity: 1 },
        ] } as any;
        expect(toCartResponse(cart)).toMatchObject({ itemCount: 3, subtotalCents: 6000, items: [{ lineTotalCents: 3600 }, { lineTotalCents: 2400 }] });
    });

    it('marks an inactive or empty product as not in stock', () => {
        const product = { _id: oid('3'.repeat(24)), sku: 'S', name: 'N', description: '', category: 'c', priceCents: 1, currency: 'USD', stock: 0, active: true } as any;
        expect(toProductResponse(product).inStock).toBe(false);
        expect(toProductResponse({ ...product, stock: 5, active: false }).inStock).toBe(false);
        expect(toProductResponse({ ...product, stock: 5 }).inStock).toBe(true);
    });

    it('serializes order dates as ISO strings', () => {
        const order = { _id: oid('4'.repeat(24)), status: 'paid', lines: [], subtotalCents: 0, shippingCents: 0, taxCents: 0, totalCents: 0, currency: 'USD', paymentIntentId: 'pi_1', paidAt: NOW, createdAt: NOW } as any;
        expect(toOrderResponse(order)).toMatchObject({ paidAt: NOW.toISOString(), createdAt: NOW.toISOString() });
        // An order stored before archiving has no `archivedAt`: it is not archived.
        expect(toOrderResponse(order).archivedAt).toBeNull();
        expect(toOrderResponse({ ...order, archivedAt: NOW }).archivedAt).toBe(NOW.toISOString());
    });
});
