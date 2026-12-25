import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { DiscountCodeForm } from '@/components/organisms/cart/DiscountCodeForm';
import { capturedFlowEvents } from '@/storybook/flowEvents';
import { flowStatusChanged } from '@/store/slices/flowsSlice';
import { discountApplied } from '@/store/slices/shopUiSlice';

const meta = {
  title: 'Organisms/Cart/DiscountCodeForm',
  component: DiscountCodeForm,
  args: { scope: 'cart' },
  decorators: [(Story) => <div className="max-w-sm"><Story /></div>],
} satisfies Meta<typeof DiscountCodeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** On the cart, "Apply" raises `flows:cart.apply-discount` with the typed code. */
export const EntryOnCart: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole('button', { name: 'Apply' })).toBeDisabled();
    await userEvent.type(canvas.getByLabelText('Discount code'), ' welcome10 ');
    await userEvent.click(canvas.getByRole('button', { name: 'Apply' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'cart.apply-discount', detail: { code: 'welcome10' } }]);
  },
};

/** On the checkout the same form raises `flows:checkout.apply-discount`. */
export const EntryOnCheckout: Story = {
  args: { scope: 'checkout' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Discount code'), 'WELCOME10{Enter}');
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'checkout.apply-discount', detail: { code: 'WELCOME10' } }]);
  },
};

/** An applied code is a summary; "Remove" raises `flows:cart.remove-discount`. */
export const Applied: Story = {
  parameters: { app: { store: [discountApplied('WELCOME10')] } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('Code WELCOME10 applied')).toBeInTheDocument();
    await expect(canvas.queryByLabelText('Discount code')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Remove' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'cart.remove-discount', detail: {} }]);
  },
};

export const Applying: Story = {
  parameters: { app: { store: [flowStatusChanged({ event: 'cart.apply-discount', flowId: 'cart/apply_discount', runId: 'run-1', status: 'running', error: null })] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Applying…/ })).toBeDisabled();
    await expect(canvas.getByLabelText('Discount code')).toBeDisabled();
  },
};
