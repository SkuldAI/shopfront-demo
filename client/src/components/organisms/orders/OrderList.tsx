import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Archive, Package } from 'lucide-react';
import { Badge } from '@/components/atoms/badge';
import { Button } from '@/components/atoms/button';
import { EmptyState } from '@/components/molecules/EmptyState';
import { LoadState } from '@/components/molecules/LoadState';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';
import { formatMoney } from '@/lib/money';
import type { Loadable, OrderPage } from '@/types/shop';

const STATUS_VARIANT = { paid: 'default', pending: 'secondary', failed: 'destructive' } as const;

/**
 * Organism: the customer's orders, newest first, or (`archived`) the orders they archived. It
 * renders the orders its page read; "View" raises the COMMAND `flows:orders.open-order`,
 * "Archive" `flows:orders.archive-order` and, on an archived order, "Restore"
 * `flows:orders.unarchive-order`, each with the id of the order. A link leads to the other list.
 */
export function OrderList({ orders, archived = false }: { orders: Loadable<OrderPage>; archived?: boolean }) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const emit = useEmit(root);
  const archiving = useFlowStatus('orders.archive-order');
  const restoring = useFlowStatus('orders.unarchive-order');
  const isBusy = archiving.isPending || restoring.isPending;
  const items = orders.data?.items ?? [];
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

  return (
    <div ref={root} className="max-w-2xl space-y-4">
      <p className="text-end text-sm">
        <Link to={archived ? '/orders' : '/orders?archived=true'} className="font-medium text-primary underline-offset-4 hover:underline">
          {t(archived ? 'orders.backToOrders' : 'orders.showArchived')}
        </Link>
      </p>
      <LoadState isLoading={orders.isLoading} isError={orders.isError} onRetry={() => orders.refetch()}>
        {items.length === 0 ? (
          <EmptyState
            icon={archived ? Archive : Package}
            title={t(archived ? 'orders.emptyArchived' : 'orders.empty')}
            description={t(archived ? 'orders.emptyArchivedDescription' : 'orders.emptyDescription')}
          />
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
                  {order.archivedAt ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      aria-label={t('orders.restoreOrderOf', { date: date(order.createdAt) })}
                      onClick={() => emit('orders.unarchive-order', { orderId: order._id })}
                    >
                      {t('orders.restore')}
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      aria-label={t('orders.archiveOrderOf', { date: date(order.createdAt) })}
                      onClick={() => emit('orders.archive-order', { orderId: order._id })}
                    >
                      {t('orders.archive')}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}
