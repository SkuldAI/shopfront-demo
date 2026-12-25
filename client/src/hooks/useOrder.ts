import { useQuery } from '@tanstack/react-query';
import { api } from '@/infra/apiClient';
import { queryKeys } from '@/lib/queryKeys';
import type { Order } from '@/types/shop';

/** Reads one order of the signed-in customer, with its lines, totals and applied discount. */
export function useOrder(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.orders.detail(id ?? ''),
    queryFn: () => api.get<Order>(`orders/${id}`),
    enabled: Boolean(id),
  });
}
