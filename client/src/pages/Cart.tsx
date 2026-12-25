import { useTranslation } from 'react-i18next';
import { CartView } from '@/components/organisms/cart/CartView';
import { AppShell } from '@/components/templates/AppShell';
import { useCart } from '@/hooks/useCart';
import { useAppSelector } from '@/store/hooks';
import { selectDiscountCode } from '@/store/slices/shopUiSlice';

/**
 * Shows the customer's cart, priced with the applied discount code when there is one.
 *
 * @story Manage the cart
 * @actor Customer
 * @screen Cart (/cart)
 */
export default function Cart() {
  const { t } = useTranslation();
  const discountCode = useAppSelector(selectDiscountCode);
  const cart = useCart(discountCode);

  return (
    <AppShell title={t('cart.title')}>
      <CartView cart={cart} />
    </AppShell>
  );
}
