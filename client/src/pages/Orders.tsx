import { useTranslation } from 'react-i18next';
import { OrderList } from '@/components/organisms/orders/OrderList';
import { AppShell } from '@/components/templates/AppShell';
import { useOrders } from '@/hooks/useOrders';

/**
 * Lists the customer's orders, newest first.
 *
 * @story Track an order
 * @actor Customer
 * @screen Orders (/orders)
 */
export default function Orders() {
  const { t } = useTranslation();
  const orders = useOrders();

  return (
    <AppShell title={t('orders.title')}>
      <OrderList orders={orders} />
    </AppShell>
  );
}
