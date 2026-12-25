import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/atoms/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/atoms/card';
import { Input } from '@/components/atoms/input';
import { Label } from '@/components/atoms/label';
import { Spinner } from '@/components/atoms/spinner';
import { useEmit } from '@/hooks/useEmit';
import { useFlowStatus } from '@/hooks/useFlowStatus';

/** Form-level checks, for inline messages. The flow's `input` and the server validate again. */
const signInSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
});

type SignInValues = z.infer<typeof signInSchema>;

/**
 * Organism: collects email and password and raises the COMMAND `flows:auth.sign-in` from its
 * root element. No fetch: the UI flow `auth/sign_in` calls the server, keeps the session and
 * opens the catalogue; the pending state comes back through `useFlowStatus`.
 */
export function SignInForm() {
  const { t } = useTranslation();
  const root = useRef<HTMLFormElement>(null);
  const emit = useEmit(root);
  const { isPending } = useFlowStatus('auth.sign-in');
  const form = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } });

  const handleSubmit = form.handleSubmit((values) => {
    emit('auth.sign-in', { email: values.email.trim(), password: values.password });
  });

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('auth.signIn')}</CardTitle>
        <CardDescription>{t('auth.signInPrompt')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={root} onSubmit={handleSubmit} className="space-y-4" aria-busy={isPending} noValidate>
          <div className="space-y-2">
            <Label htmlFor="sign-in-email">{t('auth.email')}</Label>
            <Input id="sign-in-email" type="email" autoComplete="email" disabled={isPending} {...form.register('email')} />
            {form.formState.errors.email ? <p role="alert" className="text-sm text-destructive">{t('auth.errors.emailRequired')}</p> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sign-in-password">{t('auth.password')}</Label>
            <Input id="sign-in-password" type="password" autoComplete="current-password" disabled={isPending} {...form.register('password')} />
            {form.formState.errors.password ? <p role="alert" className="text-sm text-destructive">{t('auth.errors.passwordRequired')}</p> : null}
          </div>
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? <Spinner label={t('auth.signingIn')} /> : null}
            {isPending ? t('auth.signingIn') : t('auth.signIn')}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        <span className="me-1">{t('auth.noAccount')}</span>
        <Link to="/signup" className="font-medium text-primary underline-offset-4 hover:underline">{t('auth.signUp')}</Link>
      </CardFooter>
    </Card>
  );
}
