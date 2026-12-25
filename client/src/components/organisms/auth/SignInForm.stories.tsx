import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { SignInForm } from '@/components/organisms/auth/SignInForm';
import { capturedFlowEvents } from '@/storybook/flowEvents';
import { flowStatusChanged } from '@/store/slices/flowsSlice';

const meta = {
  title: 'Organisms/Auth/SignInForm',
  component: SignInForm,
  parameters: { app: { route: '/login', auth: { status: 'anonymous', customer: null } } },
} satisfies Meta<typeof SignInForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Submitting raises the COMMAND `flows:auth.sign-in` (see the events panel under the form). */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Email'), ' ada@example.com ');
    await userEvent.type(canvas.getByLabelText('Password'), 'correct horse');
    await userEvent.click(canvas.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(capturedFlowEvents(canvasElement)).toEqual([
      { name: 'auth.sign-in', detail: { email: 'ada@example.com', password: 'correct horse' } },
    ]));
    await expect(canvas.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/signup');
  },
};

/** Empty fields are stopped by the form: no event is raised. */
export const Invalid: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Sign in' }));
    await expect(await canvas.findByText('Enter your email')).toBeInTheDocument();
    await expect(canvas.getByText('Enter your password')).toBeInTheDocument();
    await expect(capturedFlowEvents(canvasElement)).toEqual([]);
  },
};

/** The pending state is read from the `flows` slice (the dom trigger writes it in the app). */
export const SigningIn: Story = {
  parameters: { app: { route: '/login', auth: { status: 'anonymous', customer: null }, store: [flowStatusChanged({ event: 'auth.sign-in', flowId: 'auth/sign_in', runId: 'run-1', status: 'running', error: null })] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Signing in…/ })).toBeDisabled();
    await expect(canvas.getByLabelText('Email')).toBeDisabled();
  },
};
