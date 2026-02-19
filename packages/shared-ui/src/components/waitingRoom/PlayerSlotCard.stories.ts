import type { Meta, StoryObj } from '@storybook/svelte-vite';
import PlayerSlotCard from './PlayerSlotCard.svelte';
import type { PlayerSlotInfo } from './PlayerSlotCard.svelte';

const meta = {
    title: 'WaitingRoom/PlayerSlotCard',
    component: PlayerSlotCard,
    tags: ['autodocs'],
    argTypes: {
        slotIndex: {
            control: { type: 'number' }
        }
    }
} satisfies Meta<PlayerSlotCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OpenSlot: Story = {
    args: {
        slotIndex: 0,
        slotInfo: {
            type: 'open',
            name: 'Waiting...',
            color: '#3b82f6',
            isCurrentPlayer: false
        }
    }
};

export const TakenSlot: Story = {
    args: {
        slotIndex: 1,
        slotInfo: {
            type: 'taken',
            name: 'Player1',
            color: '#10b981',
            isCurrentPlayer: false
        }
    }
};

export const CurrentPlayer: Story = {
    args: {
        slotIndex: 2,
        slotInfo: {
            type: 'taken',
            name: 'You',
            color: '#a855f7',
            isCurrentPlayer: true
        }
    }
};

export const AISlot: Story = {
    args: {
        slotIndex: 3,
        slotInfo: {
            type: 'ai',
            name: 'AI Player',
            color: '#f59e0b',
            isCurrentPlayer: false
        }
    }
};

export const DisabledSlot: Story = {
    args: {
        slotIndex: 4,
        slotInfo: {
            type: 'disabled',
            name: 'Disabled',
            color: '#6b7280',
            isCurrentPlayer: false
        }
    }
};

export const CreatorSlot: Story = {
    args: {
        slotIndex: 0,
        slotInfo: {
            type: 'creator',
            name: 'Game Creator',
            color: '#3b82f6',
            isCurrentPlayer: false
        }
    }
};
