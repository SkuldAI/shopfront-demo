import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { OrderDetails } from '@/components/organisms/orders/OrderDetails';
import { AppShell } from '@/components/templates/AppShell';
import { useOrder } from '@/hooks/useOrder';

/**
 * Shows one order of the customer: status, lines, totals and the discount applied to it.
 *
 * @story Track an order
 * @actor Customer
 * @screen Order (/orders/:id)
 */
export default function Order() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const order = useOrder(id);

  return (
    <AppShell title={t('orders.orderTitle')}>
      <OrderDetails order={order} />
    </AppShell>
  );
}
