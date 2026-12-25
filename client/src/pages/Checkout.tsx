import { useTranslation } from 'react-i18next';
import { CheckoutSummary } from '@/components/organisms/checkout/CheckoutSummary';
import { AppShell } from '@/components/templates/AppShell';
import { useCart } from '@/hooks/useCart';
import { useAppSelector } from '@/store/hooks';
import { selectDiscountCode } from '@/store/slices/shopUiSlice';

/**
 * Shows what the customer is about to order, with the discount, and lets them place the order.
 *
 * @story Buy a product
 * @actor Customer
 * @screen Checkout (/checkout)
 */
export default function Checkout() {
  const { t } = useTranslation();
  const discountCode = useAppSelector(selectDiscountCode);
  const cart = useCart(discountCode);

  return (
    <AppShell title={t('checkout.title')}>
      <CheckoutSummary cart={cart} />
    </AppShell>
  );
}
