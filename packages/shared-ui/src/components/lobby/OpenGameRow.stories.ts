import type { Meta, StoryObj } from '@storybook/svelte-vite';
import OpenGameRow from './OpenGameRow.svelte';
import type { BaseSlotInfo } from '../../utils/slotUtils';

interface OpenGame {
    gameId: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Array<{ slotIndex: number; name: string }>;
}

interface GameSlotInfo extends BaseSlotInfo {
    canJoin: boolean;
}

interface OpenGamesManager {
    getSlotInfo(game: OpenGame, slotIndex: number): GameSlotInfo;
    joinGameInSlot?(gameId: string, slotIndex: number): void;
    joinGame?(gameId: string): void;
}

const meta = {
    title: 'Lobby/OpenGameRow',
    component: OpenGameRow,
    tags: ['autodocs'],
    argTypes: {
        maxPlayers: {
            control: { type: 'number' }
        },
        joinMode: {
            control: { type: 'select' },
            options: ['single', 'slots']
        }
    }
} satisfies Meta<typeof OpenGameRow>;

export default meta;
type Story = StoryObj<typeof meta>;

const mockGamesManager: OpenGamesManager = {
    getSlotInfo: (game: OpenGame, slotIndex: number): GameSlotInfo => {
        const player = game.players?.find((p) => p.slotIndex === slotIndex);
        if (slotIndex === 0 && player?.name) {
            return {
                type: 'creator',
                name: player.name,
                canJoin: false
            };
        }
        if (player?.name) {
            return {
                type: 'taken',
                name: player.name,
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
    },
    joinGame: (gameId: string) => {
        console.log(`Joining game ${gameId}`);
    }
};

export const SlotSelectMode: Story = {
    args: {
        game: {
            gameId: 'game-123',
            creator: 'Player1',
            playerCount: 2,
            maxPlayers: 4,
            createdAt: Date.now() - 300000,
            players: [
                { slotIndex: 0, name: 'Player1' },
                { slotIndex: 1, name: 'Player2' }
            ]
        },
        gamesManager: mockGamesManager,
        maxPlayers: 4,
        joinMode: 'slots'
    }
};

export const SingleJoinMode: Story = {
    args: {
        game: {
            gameId: 'game-abc',
            creator: 'Host',
            playerCount: 3,
            maxPlayers: 5,
            createdAt: Date.now() - 120000,
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Alex' },
                { slotIndex: 2, name: 'Sam' }
            ]
        },
        gamesManager: mockGamesManager,
        maxPlayers: 5,
        joinMode: 'single'
    }
};

export const FullGame: Story = {
    args: {
        game: {
            gameId: 'game-456',
            creator: 'Player1',
            playerCount: 4,
            maxPlayers: 4,
            createdAt: Date.now() - 600000,
            players: [
                { slotIndex: 0, name: 'A' },
                { slotIndex: 1, name: 'B' },
                { slotIndex: 2, name: 'C' },
                { slotIndex: 3, name: 'D' }
            ]
        },
        gamesManager: mockGamesManager,
        maxPlayers: 4,
        joinMode: 'single'
    }
};
