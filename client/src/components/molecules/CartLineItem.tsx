import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { formatMoney } from '@/lib/money';
import type { CartLine } from '@/types/shop';

interface CartLineItemProps {
  line: CartLine;
  currency: string;
  /** With it the line offers "remove"; without it the line is read-only (checkout, an order). */
  onRemove?: (line: CartLine) => void;
  isBusy?: boolean;
  /** A note under the name, e.g. that the product is no longer sold. */
  note?: string;
}

/** Molecule: one line of a cart or an order: name, quantity at unit price, line total. */
export function CartLineItem({ line, currency, onRemove, isBusy = false, note }: CartLineItemProps) {
  const { t, i18n } = useTranslation();
  const money = (cents: number) => formatMoney(cents, currency, i18n.language);

  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 space-y-1">
        <p className="truncate font-medium">{line.name}</p>
        <p className="text-sm text-muted-foreground">{t('cart.quantityAt', { quantity: line.quantity, price: money(line.unitPriceCents) })}</p>
        {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-medium">{money(line.lineTotalCents)}</span>
        {onRemove ? (
          <Button variant="ghost" size="icon" disabled={isBusy} aria-label={t('cart.removeNamed', { name: line.name })} onClick={() => onRemove(line)}>
            <Trash2 />
          </Button>
        ) : null}
      </div>
    </li>
  );
}
