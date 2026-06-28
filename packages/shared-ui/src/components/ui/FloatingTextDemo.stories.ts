import type { Meta, StoryObj } from '@storybook/svelte-vite';
import FloatingTextDemo from './FloatingTextDemo.svelte';

const meta = {
    title: 'UI/FloatingTextDemo',
    component: FloatingTextDemo,
    tags: ['autodocs'],
    argTypes: {
        messages: {
            control: { type: 'object' }
        }
    }
} satisfies Meta<typeof FloatingTextDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        messages: []
    }
};

export const WithInitialMessages: Story = {
    args: {
        messages: [
            {
                x: 200,
                y: 150,
                text: '+10 Reinforcements',
                color: '#4a90e2',
                delay: 0
            },
            {
                x: 400,
                y: 250,
                text: 'Conquered!',
                color: '#ffee11',
                delay: 500
            },
            {
                x: 600,
                y: 350,
                text: 'Victory!',
                color: '#00ff88',
                delay: 1000
            }
        ]
    }
};

export const MultipleMessages: Story = {
    args: {
        messages: [
            {
                x: 100,
                y: 100,
                text: 'Message 1',
                color: '#3b82f6',
                delay: 0
            },
            {
                x: 300,
                y: 200,
                text: 'Message 2',
                color: '#10b981',
                delay: 300
            },
            {
                x: 500,
                y: 300,
                text: 'Message 3',
                color: '#f59e0b',
                delay: 600
            },
            {
                x: 700,
                y: 400,
                text: 'Message 4',
                color: '#ef4444',
                delay: 900
            }
        ]
    }
};
