import type { Meta, StoryObj } from '@storybook/svelte-vite';
import DiceDisplayWrapper from './DiceDisplayWrapper.svelte';

const meta = {
    title: 'UI/DiceDisplay',
    component: DiceDisplayWrapper,
    tags: ['autodocs'],
    argTypes: {
        dice: {
            control: { type: 'object' },
            description: 'Array of dice values (1-6)'
        },
        color: {
            control: { type: 'color' },
            description: 'Color of the dice'
        },
        offsetX: {
            control: { type: 'number' },
            description: 'Horizontal offset for positioning'
        },
        innerOffset: {
            control: { type: 'number' },
            description: 'Additional offset for first die'
        }
    }
} satisfies Meta<typeof DiceDisplayWrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        dice: [3, 4],
        color: '#2563eb',
        offsetX: 10,
        innerOffset: 0
    }
};

export const SingleDie: Story = {
    args: {
        dice: [6],
        color: '#dc2626',
        offsetX: 50,
        innerOffset: 0
    }
};

export const TwoDice: Story = {
    args: {
        dice: [1, 6],
        color: '#16a34a',
        offsetX: 20,
        innerOffset: 0
    }
};

export const ThreeDice: Story = {
    args: {
        dice: [2, 4, 6],
        color: '#a855f7',
        offsetX: 10,
        innerOffset: 0
    }
};

export const AllFaces: Story = {
    args: {
        dice: [1, 2, 3, 4, 5, 6],
        color: '#ec4899',
        offsetX: 5,
        innerOffset: 0
    }
};

export const PlayerColors: Story = {
    args: {
        dice: [3, 5],
        color: '#dc2626',
        offsetX: 20,
        innerOffset: 0
    }
};
