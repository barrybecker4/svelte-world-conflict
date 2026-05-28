import type { Meta, StoryObj } from '@storybook/svelte-vite';
import ComparisonValueTooltipStoryDemo from './ComparisonValueTooltip.story-demo.svelte';

const meta = {
    title: 'UI/ComparisonValueTooltip',
    component: ComparisonValueTooltipStoryDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof ComparisonValueTooltipStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        title: 'Market cap'
    }
};
