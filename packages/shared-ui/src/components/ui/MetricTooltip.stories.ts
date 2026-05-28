import type { Meta, StoryObj } from '@storybook/svelte-vite';
import MetricTooltipStoryDemo from './MetricTooltip.story-demo.svelte';

const meta = {
    title: 'UI/MetricTooltip',
    component: MetricTooltipStoryDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        backgrounds: { default: 'dark' }
    },
    argTypes: {
        text: { control: { type: 'text' } },
        placement: { control: { type: 'select' }, options: ['top', 'bottom'] }
    }
} satisfies Meta<typeof MetricTooltipStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        text: 'Revenue includes all operating segments.',
        placement: 'top'
    }
};

export const BottomPlacement: Story = {
    args: {
        text: 'Shown below the trigger when space is tight at the top.',
        placement: 'bottom'
    }
};
