import { Navigate } from 'react-router-dom';
import { Spinner } from '@/components/atoms/spinner';
import { SignUpForm } from '@/components/organisms/auth/SignUpForm';
import { useAuth } from '@/hooks/useAuth';

/**
 * Shows the sign-up form to a visitor; a signed-in customer is sent on to the catalogue.
 *
 * @story Create an account
 * @actor Visitor
 * @screen Sign Up (/signup)
 */
export default function SignUp() {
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
      <SignUpForm />
    </div>
  );
}
