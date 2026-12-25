import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/atoms/button';
import { Spinner } from '@/components/atoms/spinner';
import { EmptyState } from '@/components/molecules/EmptyState';

interface LoadStateProps {
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  /** Rendered once the read has an answer. */
  children: ReactNode;
}

/**
 * Molecule: the three states of a read. A spinner while it loads, a message with a retry when
 * it failed, the children once it answered. It fetches nothing: the caller passes the state.
 */
export function LoadState({ isLoading, isError, onRetry, children }: LoadStateProps) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6" label={t('app.loading')} />
      </div>
    );
  }

  if (isError) {
    return (
      <EmptyState
        title={t('common.error')}
        action={<Button variant="outline" onClick={onRetry}>{t('common.retry')}</Button>}
      />
    );
  }

  return <>{children}</>;
}
