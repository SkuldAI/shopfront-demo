import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ShoppingCart } from 'lucide-react';
import { Badge } from '@/components/atoms/badge';
import { Button } from '@/components/atoms/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/atoms/card';
import { Input } from '@/components/atoms/input';
import { Label } from '@/components/atoms/label';
import { Spinner } from '@/components/atoms/spinner';
import { LoadState } from '@/components/molecules/LoadState';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';
import { formatMoney } from '@/lib/money';
import type { Loadable, Product } from '@/types/shop';

/** The server's limit of one cart line (`MAX_LINE_QUANTITY` of `cart/add_item`). */
const MAX_LINE_QUANTITY = 20;

/**
 * Organism: one product, with "add to cart". It renders the product its page read and raises
 * `flows:cart.add-item` (with the chosen quantity), `flows:cart.view` and
 * `flows:catalogue.continue-shopping` from its root element.
 */
export function ProductDetails({ product }: { product: Loadable<Product> }) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const emit = useEmit(root);
  const adding = useFlowStatus('cart.add-item');
  const [quantity, setQuantity] = useState(1);

  const item = product.data;
  const max = item ? Math.max(1, Math.min(MAX_LINE_QUANTITY, item.stock)) : 1;
  const clamp = (value: number) => Math.min(max, Math.max(1, Number.isFinite(value) ? Math.trunc(value) : 1));

  return (
    <div ref={root} className="space-y-4">
      <Button variant="ghost" onClick={() => emit('catalogue.continue-shopping', {})}>
        <ArrowLeft className="rtl:rotate-180" />
        {t('catalogue.back')}
      </Button>

      <LoadState isLoading={product.isLoading} isError={product.isError} onRetry={() => product.refetch()}>
        {item ? (
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-2xl">{item.name}</CardTitle>
              <CardDescription>{item.category}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p>{item.description}</p>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-semibold">{formatMoney(item.priceCents, item.currency, i18n.language)}</span>
                {item.inStock
                  ? <Badge variant="outline">{t('catalogue.inStock', { count: item.stock })}</Badge>
                  : <Badge variant="secondary">{t('catalogue.outOfStock')}</Badge>}
              </div>
              {item.inStock ? (
                <div className="max-w-32 space-y-2">
                  <Label htmlFor="product-quantity">{t('catalogue.quantity')}</Label>
                  <Input
                    id="product-quantity"
                    type="number"
                    min={1}
                    max={max}
                    value={quantity}
                    disabled={adding.isPending}
                    onChange={(event) => setQuantity(clamp(event.target.valueAsNumber))}
                  />
                </div>
              ) : null}
            </CardContent>
            <CardFooter className="flex-wrap gap-2">
              <Button
                disabled={!item.inStock || adding.isPending}
                onClick={() => emit('cart.add-item', { productId: item._id, quantity })}
              >
                {adding.isPending ? <Spinner label={t('cart.adding')} /> : <ShoppingCart />}
                {adding.isPending ? t('cart.adding') : t('cart.add')}
              </Button>
              <Button variant="outline" onClick={() => emit('cart.view', {})}>{t('cart.view')}</Button>
            </CardFooter>
          </Card>
        ) : null}
      </LoadState>
    </div>
  );
}
