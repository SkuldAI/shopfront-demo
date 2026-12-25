import { useQuery } from '@tanstack/react-query';
import { api } from '@/infra/apiClient';
import { queryKeys } from '@/lib/queryKeys';
import type { OrderPage } from '@/types/shop';

/**
 * Reads the signed-in customer's orders, newest first (the first page). With `archived` it reads
 * the orders they archived instead: the server keeps the two apart. The order flows invalidate
 * both after an order is archived or restored.
 */
export function useOrders(archived = false) {
  return useQuery({
    queryKey: queryKeys.orders.list(archived),
    queryFn: () => api.get<OrderPage>('orders', { archived: archived ? 'true' : undefined }),
  });
}
