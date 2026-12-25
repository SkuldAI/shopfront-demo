import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { SignUpForm } from '@/components/organisms/auth/SignUpForm';
import { capturedFlowEvents } from '@/storybook/flowEvents';
import { flowStatusChanged } from '@/store/slices/flowsSlice';

const meta = {
  title: 'Organisms/Auth/SignUpForm',
  component: SignUpForm,
  parameters: { app: { route: '/signup', auth: { status: 'anonymous', customer: null } } },
} satisfies Meta<typeof SignUpForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Submitting raises the COMMAND `flows:auth.sign-up`. */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Name'), ' Ada Lovelace ');
    await userEvent.type(canvas.getByLabelText('Email'), 'ada@example.com');
    await userEvent.type(canvas.getByLabelText('Password'), 'correct horse');
    await userEvent.click(canvas.getByRole('button', { name: 'Create an account' }));

    await waitFor(() => expect(capturedFlowEvents(canvasElement)).toEqual([
      { name: 'auth.sign-up', detail: { email: 'ada@example.com', password: 'correct horse', name: 'Ada Lovelace' } },
    ]));
  },
};

/** The name is optional: an empty one is left out of the detail. */
export const WithoutName: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Email'), 'ada@example.com');
    await userEvent.type(canvas.getByLabelText('Password'), 'correct horse');
    await userEvent.click(canvas.getByRole('button', { name: 'Create an account' }));

    await waitFor(() => expect(capturedFlowEvents(canvasElement)).toEqual([
      { name: 'auth.sign-up', detail: { email: 'ada@example.com', password: 'correct horse' } },
    ]));
  },
};

/** A malformed email and a short password are stopped by the form: no event is raised. */
export const Invalid: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Email'), 'not-an-email');
    await userEvent.type(canvas.getByLabelText('Password'), 'short');
    await userEvent.click(canvas.getByRole('button', { name: 'Create an account' }));
    await expect(await canvas.findByText('Enter a valid email')).toBeInTheDocument();
    await expect(canvas.getByText('Use at least 8 characters')).toBeInTheDocument();
    await expect(capturedFlowEvents(canvasElement)).toEqual([]);
  },
};

export const SigningUp: Story = {
  parameters: { app: { route: '/signup', auth: { status: 'anonymous', customer: null }, store: [flowStatusChanged({ event: 'auth.sign-up', flowId: 'auth/sign_up', runId: 'run-1', status: 'running', error: null })] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Creating your account…/ })).toBeDisabled();
  },
};
