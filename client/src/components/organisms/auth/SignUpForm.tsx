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
const signUpSchema = z.object({
  name: z.string().trim().max(100),
  email: z.string().trim().max(254).email(),
  password: z.string().min(8).max(128),
});

type SignUpValues = z.infer<typeof signUpSchema>;

/**
 * Organism: collects the details of a new customer and raises the COMMAND `flows:auth.sign-up`
 * from its root element. No fetch: the UI flow `auth/sign_up` creates the account, keeps the
 * session and opens the catalogue.
 */
export function SignUpForm() {
  const { t } = useTranslation();
  const root = useRef<HTMLFormElement>(null);
  const emit = useEmit(root);
  const { isPending } = useFlowStatus('auth.sign-up');
  const form = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema), defaultValues: { name: '', email: '', password: '' } });

  const handleSubmit = form.handleSubmit((values) => {
    const name = values.name.trim();
    emit('auth.sign-up', { email: values.email.trim(), password: values.password, ...(name ? { name } : {}) });
  });

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('auth.signUp')}</CardTitle>
        <CardDescription>{t('auth.signUpPrompt')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={root} onSubmit={handleSubmit} className="space-y-4" aria-busy={isPending} noValidate>
          <div className="space-y-2">
            <Label htmlFor="sign-up-name">{t('auth.name')}</Label>
            <Input id="sign-up-name" autoComplete="name" disabled={isPending} {...form.register('name')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sign-up-email">{t('auth.email')}</Label>
            <Input id="sign-up-email" type="email" autoComplete="email" disabled={isPending} {...form.register('email')} />
            {form.formState.errors.email ? <p role="alert" className="text-sm text-destructive">{t('auth.errors.emailInvalid')}</p> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sign-up-password">{t('auth.password')}</Label>
            <Input id="sign-up-password" type="password" autoComplete="new-password" disabled={isPending} {...form.register('password')} />
            {form.formState.errors.password ? <p role="alert" className="text-sm text-destructive">{t('auth.errors.passwordShort')}</p> : null}
          </div>
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? <Spinner label={t('auth.signingUp')} /> : null}
            {isPending ? t('auth.signingUp') : t('auth.signUp')}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        <span className="me-1">{t('auth.haveAccount')}</span>
        <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">{t('auth.signIn')}</Link>
      </CardFooter>
    </Card>
  );
}
