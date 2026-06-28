import type { Meta, StoryObj } from '@storybook/svelte-vite';
import PieChart from './PieChart.svelte';

const meta = {
    title: 'Charts/PieChart',
    component: PieChart,
    tags: ['autodocs'],
    argTypes: {
        title: {
            control: { type: 'text' }
        },
        height: {
            control: { type: 'text' }
        },
        animate: {
            control: { type: 'boolean' }
        }
    }
} satisfies Meta<typeof PieChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        title: 'Market Share',
        labels: ['Product A', 'Product B', 'Product C', 'Product D'],
        data: [30, 25, 20, 25],
        colors: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444'],
        height: '400px',
        animate: true
    }
};

export const FiveCategories: Story = {
    args: {
        title: 'Sales Distribution',
        labels: ['North', 'South', 'East', 'West', 'Central'],
        data: [25, 20, 18, 22, 15],
        colors: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#a855f7'],
        height: '400px',
        animate: true
    }
};

export const LargeDataset: Story = {
    args: {
        title: 'User Categories',
        labels: ['Desktop', 'Mobile', 'Tablet', 'Other'],
        data: [45, 35, 15, 5],
        colors: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444'],
        height: '500px',
        animate: true
    }
};

export const NoAnimation: Story = {
    args: {
        title: 'Static Chart',
        labels: ['Category A', 'Category B', 'Category C'],
        data: [40, 35, 25],
        colors: ['#3b82f6', '#10b981', '#f59e0b'],
        height: '400px',
        animate: false
    }
};

export const WithValueFormat: Story = {
    args: {
        title: 'Revenue by Region',
        labels: ['North America', 'Europe', 'Asia', 'Other'],
        data: [1200000, 800000, 600000, 200000],
        colors: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444'],
        height: '400px',
        animate: true,
        valueFormat: value => `$${(value / 1000).toFixed(0)}k`
    }
};
