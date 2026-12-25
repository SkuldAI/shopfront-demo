import { useParams } from 'react-router-dom';
import { ProductDetails } from '@/components/organisms/catalogue/ProductDetails';
import { AppShell } from '@/components/templates/AppShell';
import { useProduct } from '@/hooks/useProduct';

/**
 * Shows one product with its price and stock, and lets a customer add it to the cart. Public.
 *
 * @story Browse products
 * @actor Visitor
 * @screen Product (/products/:id)
 */
export default function Product() {
  const { id } = useParams<{ id: string }>();
  const product = useProduct(id);

  return (
    <AppShell>
      <ProductDetails product={product} />
    </AppShell>
  );
}
