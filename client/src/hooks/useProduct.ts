import { useQuery } from '@tanstack/react-query';
import { api } from '@/infra/apiClient';
import { queryKeys } from '@/lib/queryKeys';
import type { Product } from '@/types/shop';

/** Reads one product of the catalogue by its id. */
export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.products.detail(id ?? ''),
    queryFn: () => api.get<Product>(`products/${id}`),
    enabled: Boolean(id),
  });
}
