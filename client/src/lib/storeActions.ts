/**
 * The Redux actions UI actions dispatch through the `store` port, as plain objects.
 *
 * A UI action value-imports only `@/lib/*`, so it cannot reach the creators of a slice. Each
 * function here builds exactly the action its slice creator builds (`type` is
 * `<slice name>/<reducer name>`); `tests/lib/storeActions.test.ts` holds the two together.
 */
import type { Customer } from '@/types/shop';

/** `account` slice: the customer is signed in. */
export const setAuthenticated = (customer: Customer) => ({ type: 'account/setAuthenticated' as const, payload: customer });

/** `account` slice: nobody is signed in. */
export const setAnonymous = () => ({ type: 'account/setAnonymous' as const, payload: undefined });

/** The root reducer: every slice goes back to its initial state (sign-out). */
export const resetApp = () => ({ type: 'RESET_APP' as const, payload: undefined });

/** `shopUi` slice: the catalogue shows the results of this search. */
export const catalogueSearched = (query: string) => ({ type: 'shopUi/catalogueSearched' as const, payload: query });

/** `shopUi` slice: the server accepted this discount code for the cart. */
export const discountApplied = (code: string) => ({ type: 'shopUi/discountApplied' as const, payload: code });

/** `shopUi` slice: the cart has no discount code. */
export const discountCleared = () => ({ type: 'shopUi/discountCleared' as const, payload: undefined });
