import type { Meta, StoryObj } from '@storybook/svelte-vite';
import GameInfoHeader from './GameInfoHeader.svelte';

const meta = {
    title: 'WaitingRoom/GameInfoHeader',
    component: GameInfoHeader,
    tags: ['autodocs'],
    argTypes: {
        gameId: {
            control: { type: 'text' }
        },
        playerCount: {
            control: { type: 'number' }
        },
        maxPlayers: {
            control: { type: 'number' }
        },
        isConnected: {
            control: { type: 'boolean' }
        },
        showConnectionStatus: {
            control: { type: 'boolean' }
        }
    }
} satisfies Meta<typeof GameInfoHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        gameId: 'game-123-abc',
        playerCount: 2,
        maxPlayers: 4,
        isConnected: true,
        showConnectionStatus: true
    }
};

export const NotConnected: Story = {
    args: {
        gameId: 'game-123-abc',
        playerCount: 2,
        maxPlayers: 4,
        isConnected: false,
        showConnectionStatus: true
    }
};

export const FullGame: Story = {
    args: {
        gameId: 'game-456-def',
        playerCount: 4,
        maxPlayers: 4,
        isConnected: true,
        showConnectionStatus: true
    }
};

export const WithoutConnectionStatus: Story = {
    args: {
        gameId: 'game-789-ghi',
        playerCount: 1,
        maxPlayers: 4,
        isConnected: true,
        showConnectionStatus: false
    }
};

export const LongGameId: Story = {
    args: {
        gameId: 'very-long-game-id-with-many-characters',
        playerCount: 3,
        maxPlayers: 6,
        isConnected: true,
        showConnectionStatus: true
    }
};
