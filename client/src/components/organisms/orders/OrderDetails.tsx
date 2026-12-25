import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/atoms/badge';
import { Button } from '@/components/atoms/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/atoms/card';
import { CartLineItem } from '@/components/molecules/CartLineItem';
import { LoadState } from '@/components/molecules/LoadState';
import { TotalsList, type TotalsRow } from '@/components/molecules/TotalsList';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';
import { formatMoney } from '@/lib/money';
import type { Loadable, Order } from '@/types/shop';

const STATUS_VARIANT = { paid: 'default', pending: 'secondary', failed: 'destructive' } as const;

/**
 * Organism: one order: its status, its lines and its totals, with the discount code that was
 * redeemed for it. It renders the order its page read; "Continue shopping" raises
 * `flows:catalogue.continue-shopping`, "Archive" `flows:orders.archive-order` and, on an archived
 * order, "Restore" `flows:orders.unarchive-order`.
 */
export function OrderDetails({ order }: { order: Loadable<Order> }) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const emit = useEmit(root);
  const archiving = useFlowStatus('orders.archive-order');
  const restoring = useFlowStatus('orders.unarchive-order');
  const isBusy = archiving.isPending || restoring.isPending;

  const data = order.data;
  const money = (cents: number) => formatMoney(cents, data?.currency ?? 'USD', i18n.language);

  const rows: TotalsRow[] = data ? [
    { label: t('totals.subtotal'), amount: money(data.subtotalCents) },
    ...(data.discount ? [{ label: t('totals.discount', { code: data.discount.code }), amount: `−${money(data.discount.amountCents)}` }] : []),
    { label: t('totals.shipping'), amount: money(data.shippingCents) },
    { label: t('totals.tax'), amount: money(data.taxCents) },
    { label: t('totals.total'), amount: money(data.totalCents), isTotal: true },
  ] : [];

  return (
    <div ref={root} className="max-w-2xl">
      <LoadState isLoading={order.isLoading} isError={order.isError} onRetry={() => order.refetch()}>
        {data ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <CardTitle>{t('orders.orderOf', { date: new Date(data.createdAt).toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) })}</CardTitle>
                <div className="flex items-center gap-2">
                  {data.archivedAt ? <Badge variant="outline">{t('orders.archivedBadge')}</Badge> : null}
                  <Badge variant={STATUS_VARIANT[data.status]}>{t(`orders.status.${data.status}`)}</Badge>
                </div>
              </div>
              <CardDescription>{t(`orders.statusHint.${data.status}`)}</CardDescription>
              {data.archivedAt ? <CardDescription>{t('orders.archivedHint')}</CardDescription> : null}
            </CardHeader>
            <CardContent className="space-y-6">
              <ul className="divide-y">
                {data.lines.map((line) => (
                  <CartLineItem key={line.productId} line={line} currency={data.currency} note={line.available ? undefined : t('orders.noLongerSold')} />
                ))}
              </ul>
              {data.discount ? <p className="text-sm">{t('orders.discountApplied', { code: data.discount.code, amount: money(data.discount.amountCents) })}</p> : null}
              <TotalsList rows={rows} />
            </CardContent>
            <CardFooter className="justify-end gap-2">
              {data.archivedAt ? (
                <Button variant="ghost" disabled={isBusy} onClick={() => emit('orders.unarchive-order', { orderId: data._id })}>{t('orders.restore')}</Button>
              ) : (
                <Button variant="ghost" disabled={isBusy} onClick={() => emit('orders.archive-order', { orderId: data._id })}>{t('orders.archive')}</Button>
              )}
              <Button variant="outline" onClick={() => emit('catalogue.continue-shopping', {})}>{t('cart.continueShopping')}</Button>
            </CardFooter>
          </Card>
        ) : null}
      </LoadState>
    </div>
  );
}
