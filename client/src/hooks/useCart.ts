import { useQuery } from '@tanstack/react-query';
import { api } from '@/infra/apiClient';
import { queryKeys } from '@/lib/queryKeys';
import type { Cart } from '@/types/shop';

/**
 * Reads the signed-in customer's cart. With a `discountCode` the server prices the cart with it
 * (a preview: nothing is redeemed) and answers 400 when the code is unusable. The cart flows
 * invalidate these queries after every write.
 */
export function useCart(discountCode: string | null = null) {
  return useQuery({
    queryKey: queryKeys.cart.current(discountCode),
    queryFn: () => api.get<Cart>('cart', { discountCode: discountCode ?? undefined }),
  });
}
