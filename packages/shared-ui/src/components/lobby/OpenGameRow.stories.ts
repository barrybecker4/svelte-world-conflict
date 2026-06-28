import type { Meta, StoryObj } from '@storybook/svelte-vite';
import OpenGameRow from './OpenGameRow.svelte';
import type { BaseSlotInfo } from '../../utils/slotUtils';

interface OpenGame {
    gameId: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
}

interface GameSlotInfo extends BaseSlotInfo {
    canJoin: boolean;
}

interface OpenGamesManager {
    getSlotInfo(game: OpenGame, slotIndex: number): GameSlotInfo;
    joinGameInSlot(gameId: string, slotIndex: number): void;
}

const meta = {
    title: 'Lobby/OpenGameRow',
    component: OpenGameRow,
    tags: ['autodocs'],
    argTypes: {
        maxPlayers: {
            control: { type: 'number' }
        }
    }
} satisfies Meta<typeof OpenGameRow>;

export default meta;
type Story = StoryObj<typeof meta>;

const mockGamesManager: OpenGamesManager = {
    getSlotInfo: (game: OpenGame, slotIndex: number): GameSlotInfo => {
        if (slotIndex === 0) {
            return {
                type: 'creator',
                name: game.creator || 'Creator',
                canJoin: false
            };
        }
        if (slotIndex < game.playerCount) {
            return {
                type: 'taken',
                name: `Player ${slotIndex + 1}`,
                canJoin: false
            };
        }
        return {
            type: 'open',
            name: 'Join',
            canJoin: true
        };
    },
    joinGameInSlot: (gameId: string, slotIndex: number) => {
        console.log(`Joining game ${gameId} in slot ${slotIndex}`);
    }
} as OpenGamesManager;

export const Default: Story = {
    args: {
        game: {
            gameId: 'game-123',
            creator: 'Player1',
            playerCount: 2,
            maxPlayers: 4,
            createdAt: Date.now() - 300000 // 5 minutes ago
        },
        gamesManager: mockGamesManager,
        maxPlayers: 4
    }
};

export const FullGame: Story = {
    args: {
        game: {
            gameId: 'game-456',
            creator: 'Player1',
            playerCount: 4,
            maxPlayers: 4,
            createdAt: Date.now() - 600000 // 10 minutes ago
        },
        gamesManager: mockGamesManager,
        maxPlayers: 4
    }
};

export const EmptyGame: Story = {
    args: {
        game: {
            gameId: 'game-789',
            creator: 'Player1',
            playerCount: 1,
            maxPlayers: 4,
            createdAt: Date.now() - 10000 // 10 seconds ago
        },
        gamesManager: mockGamesManager,
        maxPlayers: 4
    }
};

export const SixPlayers: Story = {
    args: {
        game: {
            gameId: 'game-abc',
            creator: 'Player1',
            playerCount: 3,
            maxPlayers: 6,
            createdAt: Date.now() - 120000 // 2 minutes ago
        },
        gamesManager: mockGamesManager,
        maxPlayers: 6
    }
};
