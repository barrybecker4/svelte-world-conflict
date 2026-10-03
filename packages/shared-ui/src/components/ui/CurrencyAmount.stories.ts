import type { Meta, StoryObj } from '@storybook/svelte-vite';
import CurrencyAmount from './CurrencyAmount.svelte';

const meta = {
    title: 'UI/CurrencyAmount',
    component: CurrencyAmount,
    tags: ['autodocs'],
    parameters: {
        layout: 'centered',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof CurrencyAmount>;

export default meta;
type Story = StoryObj<typeof meta>;

export const UsdCompact: Story = {
    args: {
        value: '$12.4M',
        scaleAmount: 12_400_000,
        scaleTooltipMode: 'usdFiat'
    }
};

export const BtcSats: Story = {
    args: {
        value: '42,500 sat',
        scaleAmount: 42_500,
        scaleTooltipMode: 'compact'
    }
};

export const SubSat: Story = {
    args: {
        value: '12.80 asat'
    }
};

export const CustomTitle: Story = {
    args: {
        value: '$1.2B',
        title: 'Full balance in USD'
    }
};
