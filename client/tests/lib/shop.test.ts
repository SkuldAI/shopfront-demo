import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_DISCOUNT_CODE_LENGTH, discountErrorKey, isDiscountError, normalizeDiscountCode } from '@/lib/discount';
import { formatMoney } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import * as creators from '@/lib/storeActions';
import { createAppStore } from '@/store';
import { setAnonymous, setAuthenticated } from '@/store/slices/accountSlice';
import { resetApp } from '@/store/slices/resetApp';
import { catalogueSearched, discountApplied, discountCleared, selectCatalogueQuery, selectDiscountCode } from '@/store/slices/shopUiSlice';

const ADA = { _id: 'c1', email: 'ada@example.com', name: 'Ada' };

describe('lib/storeActions', () => {
  // Actions may import only lib (FLOW-002), so lib repeats the slice action creators as plain
  // objects. This is what keeps the two from drifting apart.
  it.each([
    ['setAuthenticated', creators.setAuthenticated(ADA), setAuthenticated(ADA)],
    ['setAnonymous', creators.setAnonymous(), setAnonymous()],
    ['resetApp', creators.resetApp(), resetApp()],
    ['catalogueSearched', creators.catalogueSearched('tea'), catalogueSearched('tea')],
    ['discountApplied', creators.discountApplied('WELCOME10'), discountApplied('WELCOME10')],
    ['discountCleared', creators.discountCleared(), discountCleared()],
  ])('%s is the action its slice creates', (_, fromLib, fromSlice) => {
    expect(fromLib).toEqual(fromSlice);
  });

  it('covers every creator the file exports', () => {
    expect(Object.keys(creators).sort()).toEqual(['catalogueSearched', 'discountApplied', 'discountCleared', 'resetApp', 'setAnonymous', 'setAuthenticated']);
  });

  it('the store reduces them: sign in, search, discount, reset', () => {
    const store = createAppStore();
    store.dispatch(creators.setAuthenticated(ADA));
    store.dispatch(creators.catalogueSearched('tea'));
    store.dispatch(creators.discountApplied('WELCOME10'));
    expect(store.getState().account).toMatchObject({ status: 'authenticated', customer: ADA });
    expect(selectCatalogueQuery(store.getState())).toBe('tea');
    expect(selectDiscountCode(store.getState())).toBe('WELCOME10');

    store.dispatch(creators.discountCleared());
    expect(selectDiscountCode(store.getState())).toBeNull();

    store.dispatch(creators.discountApplied('WELCOME10'));
    store.dispatch(creators.resetApp());
    store.dispatch(creators.setAnonymous());
    expect(store.getState().account).toMatchObject({ status: 'anonymous', customer: null });
    expect(selectCatalogueQuery(store.getState())).toBe('');
    expect(selectDiscountCode(store.getState())).toBeNull();
  });
});

describe('lib/discount', () => {
  it('normalizes a code the way the server stores it', () => {
    expect(normalizeDiscountCode('  welcome10 ')).toBe('WELCOME10');
    expect(normalizeDiscountCode('Spring-5')).toBe('SPRING-5');
  });

  it('allows as many characters as the server does', () => {
    // Read from the server source: its lib is not importable from the client (other aliases).
    const server = fs.readFileSync(path.resolve(__dirname, '../../../server/src/lib/discount.ts'), 'utf8');
    const serverMax = Number(/export const MAX_DISCOUNT_CODE_LENGTH = (\d+);/.exec(server)?.[1]);
    expect(serverMax).toBeGreaterThan(0);
    expect(MAX_DISCOUNT_CODE_LENGTH).toBe(serverMax);
  });

  it.each([
    ['discount_invalid', 'discount.errors.invalid'],
    ['discount_not_yet_valid', 'discount.errors.notYetValid'],
    ['discount_expired', 'discount.errors.expired'],
    ['discount_exhausted', 'discount.errors.exhausted'],
    ['discount_min_subtotal', 'discount.errors.minSubtotal'],
  ])('%s is a discount refusal with its own message', (code, key) => {
    expect(isDiscountError(code)).toBe(true);
    expect(discountErrorKey(code)).toBe(key);
  });

  it.each([['HTTP_400'], ['HTTP_500'], ['toString'], [''], [undefined]])('%s is not a discount refusal', (code) => {
    // 'toString' is on every object: a code is looked up among the table's own keys only.
    expect(isDiscountError(code)).toBe(false);
    expect(discountErrorKey(code)).toBe('discount.errors.failed');
  });
});

describe('lib/money', () => {
  it('formats cents in the currency of the cart', () => {
    expect(formatMoney(1250, 'USD')).toBe('$12.50');
    expect(formatMoney(0, 'USD')).toBe('$0.00');
    expect(formatMoney(3832, 'EUR', 'en')).toBe('€38.32');
  });

  it('falls back to a plain amount for a currency code Intl refuses', () => {
    expect(formatMoney(1250, 'not-a-currency')).toBe('12.50 not-a-currency');
  });
});

describe('lib/queryKeys', () => {
  it('a cart with a discount code is another cache entry under the same prefix', () => {
    const [plain, coded] = [queryKeys.cart.current(null), queryKeys.cart.current('WELCOME10')];
    expect(plain).not.toEqual(coded);
    for (const key of [plain, coded]) expect(key.slice(0, queryKeys.cart.all.length)).toEqual([...queryKeys.cart.all]);
  });

  it('product and order keys sit under their prefix, so one invalidation refreshes list and detail', () => {
    for (const key of [queryKeys.products.list('tea'), queryKeys.products.detail('p1')]) expect(key.slice(0, queryKeys.products.all.length)).toEqual([...queryKeys.products.all]);
    for (const key of [queryKeys.orders.list(), queryKeys.orders.detail('o1')]) expect(key.slice(0, queryKeys.orders.all.length)).toEqual([...queryKeys.orders.all]);
    expect(queryKeys.products.list('tea')).not.toEqual(queryKeys.products.list(''));
    // The archived orders are another cache entry under the same prefix: one invalidation refreshes both lists.
    expect(queryKeys.orders.list(true)).not.toEqual(queryKeys.orders.list());
    expect(queryKeys.orders.list(true).slice(0, queryKeys.orders.all.length)).toEqual([...queryKeys.orders.all]);
  });
});
