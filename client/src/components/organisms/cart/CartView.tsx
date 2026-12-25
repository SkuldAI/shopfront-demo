import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ShoppingCart } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/atoms/card';
import { CartLineItem } from '@/components/molecules/CartLineItem';
import { EmptyState } from '@/components/molecules/EmptyState';
import { LoadState } from '@/components/molecules/LoadState';
import { TotalsList, type TotalsRow } from '@/components/molecules/TotalsList';
import { DiscountCodeForm } from '@/components/organisms/cart/DiscountCodeForm';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';
import { formatMoney } from '@/lib/money';
import type { Cart, Loadable } from '@/types/shop';

/**
 * Organism: the customer's cart: its lines (each with "remove"), the discount code and the
 * totals. It renders the cart its page read and raises `flows:cart.remove-item`,
 * `flows:checkout.start` and, from the empty cart, `flows:catalogue.continue-shopping`.
 */
export function CartView({ cart }: { cart: Loadable<Cart> }) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const emit = useEmit(root);
  const removing = useFlowStatus('cart.remove-item');

  const data = cart.data;
  const money = (cents: number) => formatMoney(cents, data?.currency ?? 'USD', i18n.language);

  const rows: TotalsRow[] = data ? [
    { label: t('totals.subtotal'), amount: money(data.subtotalCents) },
    ...(data.discount ? [{ label: t('totals.discount', { code: data.discount.code }), amount: `−${money(data.discount.amountCents)}` }] : []),
    { label: t('totals.cartTotal'), amount: money(data.discountedSubtotalCents ?? data.subtotalCents), isTotal: true },
  ] : [];

  return (
    <div ref={root} className="max-w-2xl space-y-4">
      {/* A code the server stopped accepting fails the read: it can still be removed here. */}
      {cart.isError ? <DiscountCodeForm scope="cart" /> : null}

      <LoadState isLoading={cart.isLoading} isError={cart.isError} onRetry={() => cart.refetch()}>
        {data && data.items.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>{t('cart.items', { count: data.itemCount })}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <ul className="divide-y">
                {data.items.map((line) => (
                  <CartLineItem
                    key={line.productId}
                    line={line}
                    currency={data.currency}
                    isBusy={removing.isPending}
                    onRemove={(removed) => emit('cart.remove-item', { productId: removed.productId })}
                  />
                ))}
              </ul>
              <DiscountCodeForm scope="cart" />
              <TotalsList rows={rows} />
              <p className="text-sm text-muted-foreground">{t('totals.shippingAndTaxLater')}</p>
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => emit('checkout.start', {})}>{t('cart.checkout')}</Button>
            </CardFooter>
          </Card>
        ) : (
          <EmptyState
            icon={ShoppingCart}
            title={t('cart.empty')}
            description={t('cart.emptyDescription')}
            action={<Button onClick={() => emit('catalogue.continue-shopping', {})}>{t('cart.continueShopping')}</Button>}
          />
        )}
      </LoadState>
    </div>
  );
}
