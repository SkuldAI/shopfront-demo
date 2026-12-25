import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { OrderList } from '@/components/organisms/orders/OrderList';
import { AppShell } from '@/components/templates/AppShell';
import { useOrders } from '@/hooks/useOrders';

/**
 * Lists the customer's orders, newest first; with `?archived=true`, the orders they archived.
 *
 * @story Track an order
 * @actor Customer
 * @screen Orders (/orders)
 */
export default function Orders() {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  const archived = search.get('archived') === 'true';
  const orders = useOrders(archived);

  return (
    <AppShell title={t(archived ? 'orders.archivedTitle' : 'orders.title')}>
      <OrderList orders={orders} archived={archived} />
    </AppShell>
  );
}
