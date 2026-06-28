import type { Meta, StoryObj } from '@storybook/svelte-vite';
import FloatingTextWrapper from './FloatingTextWrapper.svelte';

const meta = {
    title: 'UI/FloatingTextWrapper',
    component: FloatingTextWrapper,
    tags: ['autodocs'],
    argTypes: {
        x: {
            control: { type: 'number' }
        },
        y: {
            control: { type: 'number' }
        },
        text: {
            control: { type: 'text' }
        },
        color: {
            control: { type: 'color' }
        },
        duration: {
            control: { type: 'number' }
        }
    }
} satisfies Meta<typeof FloatingTextWrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        x: 400,
        y: 300,
        text: '+5 Reinforcements',
        color: '#ffffff',
        duration: 10000
    }
};

export const TopLeft: Story = {
    args: {
        x: 100,
        y: 100,
        text: 'Top Left',
        color: '#3b82f6',
        duration: 10000
    }
};

export const BottomRight: Story = {
    args: {
        x: 700,
        y: 500,
        text: 'Bottom Right',
        color: '#10b981',
        duration: 10000
    }
};

export const Center: Story = {
    args: {
        x: 400,
        y: 300,
        text: 'Center Message',
        color: '#f59e0b',
        duration: 10000
    }
};

export const LongText: Story = {
    args: {
        x: 400,
        y: 300,
        text: 'This is a very long floating text message that spans multiple words',
        color: '#a855f7',
        duration: 10000
    }
};

export const RedText: Story = {
    args: {
        x: 400,
        y: 300,
        text: 'Critical Error!',
        color: '#ef4444',
        duration: 10000
    }
};
