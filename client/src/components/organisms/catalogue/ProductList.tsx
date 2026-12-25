import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Input } from '@/components/atoms/input';
import { Spinner } from '@/components/atoms/spinner';
import { EmptyState } from '@/components/molecules/EmptyState';
import { LoadState } from '@/components/molecules/LoadState';
import { ProductCard } from '@/components/molecules/ProductCard';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';
import type { Loadable, ProductPage } from '@/types/shop';

interface ProductListProps {
  /** The search the list shows (the empty string: the whole catalogue). */
  query: string;
  products: Loadable<ProductPage>;
}

/**
 * Organism: the catalogue. It renders the products its page read and raises three COMMANDS from
 * its root element: `flows:catalogue.search` (the search form), `flows:catalogue.open-product`
 * ("Details") and `flows:catalogue.buy-product` ("Buy"). It fetches nothing itself.
 */
export function ProductList({ query, products }: ProductListProps) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const emit = useEmit(root);
  const searching = useFlowStatus('catalogue.search');
  const [text, setText] = useState(query);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    emit('catalogue.search', { q: text.trim() });
  };

  const handleClear = () => {
    setText('');
    emit('catalogue.search', { q: '' });
  };

  const items = products.data?.items ?? [];

  return (
    <div ref={root} className="space-y-6">
      <form role="search" onSubmit={handleSearch} className="flex max-w-xl items-center gap-2">
        <Input
          type="search"
          value={text}
          maxLength={100}
          aria-label={t('catalogue.searchLabel')}
          placeholder={t('catalogue.searchPlaceholder')}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" disabled={searching.isPending}>
          {searching.isPending ? <Spinner label={t('catalogue.searching')} /> : <Search />}
          {t('catalogue.search')}
        </Button>
        {query ? <Button type="button" variant="ghost" onClick={handleClear}>{t('catalogue.clearSearch')}</Button> : null}
      </form>

      <LoadState isLoading={products.isLoading} isError={products.isError} onRetry={() => products.refetch()}>
        {items.length === 0 ? (
          <EmptyState
            icon={Search}
            title={query ? t('catalogue.noResults', { query }) : t('catalogue.empty')}
            description={query ? t('catalogue.noResultsHint') : undefined}
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((product) => (
              <li key={product._id}>
                <ProductCard
                  product={product}
                  onOpen={(chosen) => emit('catalogue.open-product', { productId: chosen._id })}
                  onBuy={(chosen) => emit('catalogue.buy-product', { productId: chosen._id })}
                />
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </div>
  );
}
