import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Package } from 'lucide-react';
import { Badge } from '@/components/atoms/badge';
import { Button } from '@/components/atoms/button';
import { EmptyState } from '@/components/molecules/EmptyState';
import { LoadState } from '@/components/molecules/LoadState';
import { useEmit } from '@/hooks/useEmit';
import { formatMoney } from '@/lib/money';
import type { Loadable, OrderPage } from '@/types/shop';

const STATUS_VARIANT = { paid: 'default', pending: 'secondary', failed: 'destructive' } as const;

/**
 * Organism: the customer's orders, newest first. It renders the orders its page read; "View"
 * raises the COMMAND `flows:orders.open-order` with the id of the order.
 */
export function OrderList({ orders }: { orders: Loadable<OrderPage> }) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const emit = useEmit(root);
  const items = orders.data?.items ?? [];
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

  return (
    <div ref={root} className="max-w-2xl">
      <LoadState isLoading={orders.isLoading} isError={orders.isError} onRetry={() => orders.refetch()}>
        {items.length === 0 ? (
          <EmptyState icon={Package} title={t('orders.empty')} description={t('orders.emptyDescription')} />
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {items.map((order) => (
              <li key={order._id} className="flex items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <p className="font-medium">{date(order.createdAt)}</p>
                  <p className="text-sm text-muted-foreground">{t('orders.itemCount', { count: order.lines.reduce((sum, line) => sum + line.quantity, 0) })}</p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={STATUS_VARIANT[order.status]}>{t(`orders.status.${order.status}`)}</Badge>
                  <span className="font-medium">{formatMoney(order.totalCents, order.currency, i18n.language)}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={t('orders.viewOrderOf', { date: date(order.createdAt) })}
                    onClick={() => emit('orders.open-order', { orderId: order._id })}
                  >
                    {t('orders.view')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}
