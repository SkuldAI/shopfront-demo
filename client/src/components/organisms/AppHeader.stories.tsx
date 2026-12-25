import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { AppHeader } from '@/components/organisms/AppHeader';
import { customer } from '@/storybook/fixtures';
import { capturedFlowEvents } from '@/storybook/flowEvents';

const meta = {
  title: 'Organisms/AppHeader',
  component: AppHeader,
  parameters: { layout: 'fullscreen', app: { route: '/' } },
} satisfies Meta<typeof AppHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Signing out raises the COMMAND `flows:auth.sign-out`. */
export const SignedIn: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole('link', { name: 'Catalogue' })).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByRole('link', { name: 'Cart' })).toHaveAttribute('href', '/cart');
    await expect(canvas.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders');
    await expect(canvas.getByText('Ada Lovelace')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Sign out' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'auth.sign-out', detail: {} }]);
  },
};

export const OnTheCart: Story = {
  parameters: { app: { route: '/cart', auth: { customer: customer({ name: null }) } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Catalogue' })).not.toHaveAttribute('aria-current');
    await expect(canvas.getByRole('link', { name: 'Cart' })).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByText('ada@example.com')).toBeInTheDocument();
  },
};

export const SignedOut: Story = {
  parameters: { app: { route: '/', auth: { status: 'anonymous', customer: null } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Catalogue' })).toBeInTheDocument();
    await expect(canvas.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    await expect(canvas.queryByRole('link', { name: 'Cart' })).toBeNull();
    await expect(canvas.queryByRole('button', { name: 'Sign out' })).toBeNull();
  },
};
