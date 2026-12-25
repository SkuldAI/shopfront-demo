import { cn } from '@/lib/utils';

export interface TotalsRow {
  label: string;
  /** Already formatted, e.g. `$25.00` or `−$2.50`. */
  amount: string;
  /** The row the customer pays: drawn stronger, above a rule. */
  isTotal?: boolean;
}

/** Molecule: the money rows under a cart or an order (subtotal, discount, shipping, tax, total). */
export function TotalsList({ rows, className }: { rows: TotalsRow[]; className?: string }) {
  return (
    <dl className={cn('space-y-2 text-sm', className)}>
      {rows.map((row) => (
        <div key={row.label} className={cn('flex items-center justify-between gap-4', row.isTotal ? 'border-t pt-2 text-base font-semibold' : 'text-muted-foreground')}>
          <dt>{row.label}</dt>
          <dd className={row.isTotal ? undefined : 'text-foreground'}>{row.amount}</dd>
        </div>
      ))}
    </dl>
  );
}
