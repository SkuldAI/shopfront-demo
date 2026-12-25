import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/atoms/badge';
import { Button } from '@/components/atoms/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/atoms/card';
import { formatMoney } from '@/lib/money';
import type { Product } from '@/types/shop';

interface ProductCardProps {
  product: Product;
  /** The visitor wants to see the product. */
  onOpen: (product: Product) => void;
  /** The visitor wants to buy it. Offered only while the product is in stock. */
  onBuy: (product: Product) => void;
}

/** Molecule: one product of the catalogue. It raises callbacks; the list above emits the events. */
export function ProductCard({ product, onOpen, onBuy }: ProductCardProps) {
  const { t, i18n } = useTranslation();

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>{product.name}</CardTitle>
        <CardDescription>{product.category}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 space-y-3">
        <p className="line-clamp-3 text-sm text-muted-foreground">{product.description}</p>
        <div className="flex items-center justify-between gap-2">
          <span className="text-lg font-semibold">{formatMoney(product.priceCents, product.currency, i18n.language)}</span>
          {product.inStock ? null : <Badge variant="secondary">{t('catalogue.outOfStock')}</Badge>}
        </div>
      </CardContent>
      <CardFooter className="gap-2">
        <Button variant="outline" aria-label={t('catalogue.detailsOf', { name: product.name })} onClick={() => onOpen(product)}>
          {t('catalogue.details')}
        </Button>
        {product.inStock ? (
          <Button aria-label={t('catalogue.buyNamed', { name: product.name })} onClick={() => onBuy(product)}>
            {t('catalogue.buy')}
          </Button>
        ) : null}
      </CardFooter>
    </Card>
  );
}
