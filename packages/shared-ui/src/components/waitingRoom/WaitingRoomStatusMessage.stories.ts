import type { Meta, StoryObj } from '@storybook/svelte-vite';
import WaitingRoomStatusMessage from './WaitingRoomStatusMessage.svelte';

const meta = {
    title: 'WaitingRoom/WaitingRoomStatusMessage',
    component: WaitingRoomStatusMessage,
    tags: ['autodocs'],
    argTypes: {
        openSlotsCount: {
            control: { type: 'number' }
        },
        gameId: {
            control: { type: 'text' }
        }
    }
} satisfies Meta<typeof WaitingRoomStatusMessage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WaitingForOne: Story = {
    args: {
        openSlotsCount: 1,
        gameId: 'game-123-abc'
    }
};

export const WaitingForMultiple: Story = {
    args: {
        openSlotsCount: 3,
        gameId: 'game-456-def'
    }
};

export const AllReady: Story = {
    args: {
        openSlotsCount: 0,
        gameId: 'game-789-ghi'
    }
};

export const LongGameId: Story = {
    args: {
        openSlotsCount: 2,
        gameId: 'very-long-game-id-with-many-characters'
    }
};

export const WaitingForMany: Story = {
    args: {
        openSlotsCount: 5,
        gameId: 'game-abc-123'
    }
};
