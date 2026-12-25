import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Tag } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Input } from '@/components/atoms/input';
import { Label } from '@/components/atoms/label';
import { Spinner } from '@/components/atoms/spinner';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';
import { MAX_DISCOUNT_CODE_LENGTH } from '@/lib/discount';
import { useAppSelector } from '@/store/hooks';
import { selectDiscountCode } from '@/store/slices/shopUiSlice';

interface DiscountCodeFormProps {
  /** Where the form sits: it decides which COMMAND "Apply" raises. */
  scope: 'cart' | 'checkout';
}

/**
 * Organism: the discount code of the cart. Without a code it is an entry field: "Apply" raises
 * `flows:cart.apply-discount` on the cart and `flows:checkout.apply-discount` on the checkout.
 * With an applied code (the `shopUi` slice) it is a summary with "Remove", which raises
 * `flows:cart.remove-discount`. The server decides whether a code is usable; this form only asks.
 */
export function DiscountCodeForm({ scope }: DiscountCodeFormProps) {
  const { t } = useTranslation();
  const root = useRef<HTMLFormElement>(null);
  const emit = useEmit(root);
  const applied = useAppSelector(selectDiscountCode);
  const onCart = useFlowStatus('cart.apply-discount');
  const onCheckout = useFlowStatus('checkout.apply-discount');
  const isPending = scope === 'cart' ? onCart.isPending : onCheckout.isPending;
  const [code, setCode] = useState('');
  const fieldId = `discount-code-${scope}`;

  const handleApply = (event: FormEvent) => {
    event.preventDefault();
    const typed = code.trim();
    if (!typed) return;
    if (scope === 'cart') emit('cart.apply-discount', { code: typed });
    else emit('checkout.apply-discount', { code: typed });
  };

  const handleRemove = () => {
    setCode('');
    emit('cart.remove-discount', {});
  };

  return (
    <form ref={root} onSubmit={handleApply} className="space-y-2" aria-busy={isPending}>
      {applied ? (
        <div className="flex items-center justify-between gap-3 rounded-md border bg-muted px-3 py-2">
          <p className="flex items-center gap-2 text-sm">
            <Tag className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span>{t('discount.appliedCode', { code: applied })}</span>
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={handleRemove}>{t('discount.remove')}</Button>
        </div>
      ) : (
        <>
          <Label htmlFor={fieldId}>{t('discount.label')}</Label>
          <div className="flex items-center gap-2">
            <Input
              id={fieldId}
              value={code}
              maxLength={MAX_DISCOUNT_CODE_LENGTH}
              autoComplete="off"
              placeholder={t('discount.placeholder')}
              disabled={isPending}
              onChange={(event) => setCode(event.target.value)}
            />
            <Button type="submit" variant="outline" disabled={isPending || !code.trim()}>
              {isPending ? <Spinner label={t('discount.applying')} /> : null}
              {isPending ? t('discount.applying') : t('discount.apply')}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
