import type { Meta, StoryObj } from '@storybook/svelte-vite';
import DiceDisplayWrapper from './DiceDisplayWrapper.svelte';

const meta = {
    title: 'UI/DiceDisplayWrapper',
    component: DiceDisplayWrapper,
    tags: ['autodocs'],
    argTypes: {
        dice: {
            control: { type: 'object' }
        },
        color: {
            control: { type: 'color' }
        },
        offsetX: {
            control: { type: 'number' }
        },
        innerOffset: {
            control: { type: 'number' }
        }
    }
} satisfies Meta<typeof DiceDisplayWrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        dice: [1, 2, 3],
        color: '#2563eb',
        offsetX: 10,
        innerOffset: 0
    }
};

export const SingleDie: Story = {
    args: {
        dice: [6],
        color: '#10b981',
        offsetX: 10,
        innerOffset: 0
    }
};

export const TwoDice: Story = {
    args: {
        dice: [4, 5],
        color: '#f59e0b',
        offsetX: 10,
        innerOffset: 0
    }
};

export const FiveDice: Story = {
    args: {
        dice: [1, 2, 3, 4, 5],
        color: '#a855f7',
        offsetX: 10,
        innerOffset: 0
    }
};

export const WithOffset: Story = {
    args: {
        dice: [2, 3, 4],
        color: '#ef4444',
        offsetX: 20,
        innerOffset: 5
    }
};

export const AllSixes: Story = {
    args: {
        dice: [6, 6, 6],
        color: '#3b82f6',
        offsetX: 10,
        innerOffset: 0
    }
};
