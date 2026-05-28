import type { Meta, StoryObj } from '@storybook/svelte-vite';
import CashAmountSliderStoryDemo from './CashAmountSlider.story-demo.svelte';

const meta = {
    title: 'UI/CashAmountSlider',
    component: CashAmountSliderStoryDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'padded',
        backgrounds: { default: 'dark' }
    },
    argTypes: {
        cashBalance: { control: { type: 'number' } },
        initialValue: { control: { type: 'number' } }
    }
} satisfies Meta<typeof CashAmountSliderStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        label: 'Investment amount',
        cashBalance: 10_000_000,
        initialValue: 2_500_000
    }
};

export const WithCap: Story = {
    args: {
        label: 'Buyback amount',
        cashBalance: 10_000_000,
        initialValue: 1_000_000,
        maxAmountOverride: 3_000_000
    }
};
