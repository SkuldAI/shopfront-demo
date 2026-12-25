/**
 * The shop's data shapes, taken from the server contract (`infra/contracts.gen.ts`) so a client
 * type cannot drift from a server flow's `output`. Types only.
 */
import type { ServerFlows } from '@/infra/contracts.gen';

export type Session = ServerFlows['auth/login']['output'];
export type Customer = Session['customer'];

export type ProductPage = ServerFlows['products/list_products']['output'];
export type Product = ServerFlows['products/get_product']['output'];

export type Cart = ServerFlows['cart/get_cart']['output'];
export type CartLine = Cart['items'][number];

export type OrderPage = ServerFlows['orders/list_orders']['output'];
export type OrderSummary = OrderPage['items'][number];
export type Order = ServerFlows['orders/get_order']['output'];
export type PlacedOrder = ServerFlows['checkout/checkout']['output'];

/**
 * What a page hands to the organism that renders a read: the part of a TanStack Query result
 * the organism needs (a `useQuery` result fits as it is; a story passes a plain object).
 */
export interface Loadable<T> {
  data: T | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: () => unknown;
}
