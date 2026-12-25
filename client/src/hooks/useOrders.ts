import { useQuery } from '@tanstack/react-query';
import { api } from '@/infra/apiClient';
import { queryKeys } from '@/lib/queryKeys';
import type { OrderPage } from '@/types/shop';

/** Reads the signed-in customer's orders, newest first (the first page). */
export function useOrders() {
  return useQuery({
    queryKey: queryKeys.orders.list(),
    queryFn: () => api.get<OrderPage>('orders'),
  });
}
