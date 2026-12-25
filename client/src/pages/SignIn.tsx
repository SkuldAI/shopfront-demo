import { Navigate } from 'react-router-dom';
import { Spinner } from '@/components/atoms/spinner';
import { SignInForm } from '@/components/organisms/auth/SignInForm';
import { useAuth } from '@/hooks/useAuth';

/**
 * Shows the sign-in form to a visitor; a signed-in customer is sent on to the catalogue.
 *
 * @story Sign in
 * @actor Customer
 * @screen Sign In (/login)
 */
export default function SignIn() {
  const { status } = useAuth();

  if (status === 'initializing') {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (status === 'authenticated') {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <SignInForm />
    </div>
  );
}
