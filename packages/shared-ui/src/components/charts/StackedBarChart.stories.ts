import type { Meta, StoryObj } from '@storybook/svelte-vite';
import StackedBarChart from './StackedBarChart.svelte';

const meta = {
    title: 'Charts/StackedBarChart',
    component: StackedBarChart,
    tags: ['autodocs'],
    argTypes: {
        title: { control: { type: 'text' } },
        height: { control: { type: 'text' } }
    }
} satisfies Meta<typeof StackedBarChart>;

export default meta;
type Story = StoryObj<typeof meta>;

const labels = ['Q1', 'Q2', 'Q3', 'Q4'];

export const Default: Story = {
    args: {
        title: 'Spend by category',
        labels,
        datasets: [
            { label: 'R&D', data: [40, 45, 50, 55], color: '#3b82f6' },
            { label: 'Sales', data: [30, 28, 32, 35], color: '#22c55e' },
            { label: 'Ops', data: [20, 22, 18, 20], color: '#f59e0b' }
        ],
        height: '260px'
    }
};
