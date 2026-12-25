import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ShoppingCart } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/atoms/card';
import { Spinner } from '@/components/atoms/spinner';
import { CartLineItem } from '@/components/molecules/CartLineItem';
import { EmptyState } from '@/components/molecules/EmptyState';
import { LoadState } from '@/components/molecules/LoadState';
import { TotalsList, type TotalsRow } from '@/components/molecules/TotalsList';
import { DiscountCodeForm } from '@/components/organisms/cart/DiscountCodeForm';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';
import { formatMoney } from '@/lib/money';
import { useAppSelector } from '@/store/hooks';
import { selectDiscountCode } from '@/store/slices/shopUiSlice';
import type { Cart, Loadable } from '@/types/shop';

/**
 * Organism: what the customer is about to order: the lines (read-only), the discount code
 * (summary or entry) and the totals with the discount. "Place order" raises the COMMAND
 * `flows:checkout.place-order` with the applied code; the UI flow `checkout/place_order` does
 * the rest. Shipping and tax are added by the server when the order is placed.
 */
export function CheckoutSummary({ cart }: { cart: Loadable<Cart> }) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const emit = useEmit(root);
  const placing = useFlowStatus('checkout.place-order');
  const discountCode = useAppSelector(selectDiscountCode);

  const data = cart.data;
  const money = (cents: number) => formatMoney(cents, data?.currency ?? 'USD', i18n.language);

  const rows: TotalsRow[] = data ? [
    { label: t('totals.subtotal'), amount: money(data.subtotalCents) },
    ...(data.discount ? [{ label: t('totals.discount', { code: data.discount.code }), amount: `−${money(data.discount.amountCents)}` }] : []),
    { label: t('totals.beforeShippingAndTax'), amount: money(data.discountedSubtotalCents ?? data.subtotalCents), isTotal: true },
  ] : [];

  return (
    <div ref={root} className="max-w-2xl space-y-4">
      {cart.isError ? <DiscountCodeForm scope="checkout" /> : null}

      <LoadState isLoading={cart.isLoading} isError={cart.isError} onRetry={() => cart.refetch()}>
        {data && data.items.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>{t('checkout.summary')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <ul className="divide-y">
                {data.items.map((line) => <CartLineItem key={line.productId} line={line} currency={data.currency} />)}
              </ul>
              <DiscountCodeForm scope="checkout" />
              <TotalsList rows={rows} />
              <p className="text-sm text-muted-foreground">{t('totals.shippingAndTaxAtOrder')}</p>
            </CardContent>
            <CardFooter className="justify-end">
              <Button
                disabled={placing.isPending}
                onClick={() => emit('checkout.place-order', discountCode ? { discountCode } : {})}
              >
                {placing.isPending ? <Spinner label={t('checkout.placing')} /> : null}
                {placing.isPending ? t('checkout.placing') : t('checkout.placeOrder')}
              </Button>
            </CardFooter>
          </Card>
        ) : (
          <EmptyState
            icon={ShoppingCart}
            title={t('cart.empty')}
            description={t('checkout.emptyDescription')}
            action={<Button onClick={() => emit('catalogue.continue-shopping', {})}>{t('cart.continueShopping')}</Button>}
          />
        )}
      </LoadState>
    </div>
  );
}
