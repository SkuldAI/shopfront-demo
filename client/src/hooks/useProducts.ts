import { useQuery } from '@tanstack/react-query';
import { api } from '@/infra/apiClient';
import { queryKeys } from '@/lib/queryKeys';
import type { ProductPage } from '@/types/shop';

/**
 * Reads the catalogue: the first page of products, or of the products that match `query`.
 * The UI flow `catalogue/search` fills the same cache key, so a search it just ran is not
 * fetched twice.
 */
export function useProducts(query = '') {
  return useQuery({
    queryKey: queryKeys.products.list(query),
    queryFn: () => api.get<ProductPage>('products', { q: query || undefined }),
  });
}
