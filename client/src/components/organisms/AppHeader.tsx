import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { LanguageToggle } from '@/components/molecules/LanguageToggle';
import { useAuth } from '@/hooks/useAuth';
import { useEmit } from '@/hooks/useEmit';
import { cn } from '@/lib/utils';

/**
 * Organism: the shop's navigation. The catalogue is public; the cart and the orders are offered
 * to a signed-in customer, "Sign in" to a visitor. Signing out raises the COMMAND
 * `flows:auth.sign-out`: the UI flow `auth/sign_out` ends the session.
 */
export function AppHeader() {
  const { t } = useTranslation();
  const { status, customer } = useAuth();
  const root = useRef<HTMLElement>(null);
  const emit = useEmit(root);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
      isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
    );

  return (
    <header ref={root} className="border-b">
      <div className="container flex h-14 items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <span className="me-2 font-semibold">{t('app.name')}</span>
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={linkClass}>{t('nav.catalogue')}</NavLink>
            {status === 'authenticated' ? (
              <>
                <NavLink to="/cart" className={linkClass}>{t('nav.cart')}</NavLink>
                <NavLink to="/orders" className={linkClass}>{t('nav.orders')}</NavLink>
              </>
            ) : null}
          </nav>
        </div>

        <div className="flex items-center gap-1">
          <LanguageToggle />
          {status === 'authenticated' ? (
            <>
              <span className="hidden text-sm text-muted-foreground sm:inline">
                {customer?.name ?? customer?.email}
              </span>
              <Button variant="ghost" size="icon" onClick={() => emit('auth.sign-out', {})} aria-label={t('auth.signOut')}>
                <LogOut />
              </Button>
            </>
          ) : null}
          {status === 'anonymous' ? (
            <NavLink to="/login" className={linkClass}>{t('auth.signIn')}</NavLink>
          ) : null}
        </div>
      </div>
    </header>
  );
}
