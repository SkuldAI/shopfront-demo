import { useTranslation } from 'react-i18next';
import { ProductList } from '@/components/organisms/catalogue/ProductList';
import { AppShell } from '@/components/templates/AppShell';
import { useProducts } from '@/hooks/useProducts';
import { useAppSelector } from '@/store/hooks';
import { selectCatalogueQuery } from '@/store/slices/shopUiSlice';

/**
 * Lists the products of the shop, or the ones that match the visitor's search. Public.
 *
 * @story Browse products
 * @actor Visitor
 * @screen Catalogue (/)
 */
export default function Catalogue() {
  const { t } = useTranslation();
  const query = useAppSelector(selectCatalogueQuery);
  const products = useProducts(query);

  return (
    <AppShell title={t('catalogue.title')}>
      <ProductList query={query} products={products} />
    </AppShell>
  );
}
