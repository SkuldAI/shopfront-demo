/**
 * Every react-query key, in one hierarchy.
 *
 * Keeping them here makes invalidation precise: a domain's `all` key invalidates every query of
 * that domain, a `detail(id)` key just one. Inline array literals scattered across hooks are
 * how caches quietly stop invalidating.
 */
export const queryKeys = {
  products: {
    all: ['products'] as const,
    /** `query` is the search text; the empty string is the whole catalogue. */
    list: (query: string) => [...queryKeys.products.all, 'list', query] as const,
    detail: (id: string) => [...queryKeys.products.all, 'detail', id] as const,
  },
  cart: {
    all: ['cart'] as const,
    /** The cart as priced with `discountCode` (`null`: without one). */
    current: (discountCode: string | null) => [...queryKeys.cart.all, 'current', discountCode] as const,
  },
  orders: {
    all: ['orders'] as const,
    /** The customer's list (`archived` false) and their archived orders are two cache entries. */
    list: (archived = false) => [...queryKeys.orders.all, 'list', archived ? 'archived' : 'current'] as const,
    detail: (id: string) => [...queryKeys.orders.all, 'detail', id] as const,
  },
} as const;
