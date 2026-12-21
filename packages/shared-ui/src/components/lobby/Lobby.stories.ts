import type { Meta, StoryObj } from '@storybook/svelte-vite';
import Lobby from './Lobby.svelte';
import type { BaseSlotInfo } from '../../utils/slotUtils';

interface OpenGame {
    gameId: string;
    creator?: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Array<{ slotIndex: number; name: string }>;
    playerSlots?: Array<{ type: string; slotIndex: number }>;
    settings?: any;
    pendingConfiguration?: any;
    gameType?: string;
    timeRemaining?: number;
    [key: string]: any;
}

interface OpenGamesManager {
    games: { subscribe: (callback: (value: OpenGame[]) => void) => () => void };
    loading: { subscribe: (callback: (value: boolean) => void) => () => void };
    error: { subscribe: (callback: (value: string | null) => void) => () => void };
    wsConnected?: { subscribe: (callback: (value: boolean) => void) => () => void };
    getSlotInfo: (game: any, slotIndex: number) => BaseSlotInfo;
    joinGameInSlot: (gameId: string, slotIndex: number) => void | Promise<void>;
    loadOpenGames?: () => void | Promise<void>;
    destroy?: () => void;
}

const meta = {
    title: 'Lobby/Lobby',
    component: Lobby,
    tags: ['autodocs'],
    argTypes: {
        gameTitle: {
            control: { type: 'text' }
        },
        maxPlayers: {
            control: { type: 'number' }
        },
        playerName: {
            control: { type: 'text' }
        },
        showNameInput: {
            control: { type: 'boolean' }
        },
        loading: {
            control: { type: 'boolean' }
        },
        wsConnected: {
            control: { type: 'boolean' }
        }
    }
} satisfies Meta<typeof Lobby>;

export default meta;
type Story = StoryObj<typeof meta>;

const mockGamesManager: OpenGamesManager = {
    games: {
        subscribe: callback => {
            callback([]);
            return () => {};
        }
    },
    loading: {
        subscribe: callback => {
            callback(false);
            return () => {};
        }
    },
    error: {
        subscribe: callback => {
            callback(null);
            return () => {};
        }
    },
    wsConnected: {
        subscribe: callback => {
            callback(true);
            return () => {};
        }
    },
    getSlotInfo: (game: OpenGame, slotIndex: number): BaseSlotInfo => {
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
            name: '',
            canJoin: true
        };
    },
    joinGameInSlot: (gameId: string, slotIndex: number) => {
        console.log(`Joining game ${gameId} in slot ${slotIndex}`);
    }
};

export const WithNameInput: Story = {
    args: {
        gameTitle: 'World Conflict',
        maxPlayers: 4,
        playerName: '',
        showNameInput: true,
        games: [],
        loading: false,
        error: null,
        wsConnected: false,
        onNameSubmit: (name: string) => {
            console.log('Name submitted:', name);
        },
        onNameChange: (name: string) => {
            console.log('Name changed:', name);
        }
    }
};

export const WithGames: Story = {
    args: {
        gameTitle: 'World Conflict',
        maxPlayers: 4,
        playerName: 'Player1',
        showNameInput: false,
        games: [
            {
                gameId: 'game-123',
                creator: 'Player1',
                playerCount: 2,
                maxPlayers: 4,
                createdAt: Date.now() - 300000
            },
            {
                gameId: 'game-456',
                creator: 'Player2',
                playerCount: 1,
                maxPlayers: 4,
                createdAt: Date.now() - 600000
            }
        ],
        loading: false,
        error: null,
        wsConnected: true,
        gamesManager: mockGamesManager,
        onNameSubmit: (name: string) => {
            console.log('Name submitted:', name);
        },
        onNameChange: (name: string) => {
            console.log('Name changed:', name);
        },
        onJoinGame: async (gameId: string, slotIndex: number) => {
            console.log('Joining game:', gameId, 'slot:', slotIndex);
        },
        onbackHome: () => {
            console.log('Back home clicked');
        },
        onhowToPlay: () => {
            console.log('How to play clicked');
        }
    }
};

export const Loading: Story = {
    args: {
        gameTitle: 'World Conflict',
        maxPlayers: 4,
        playerName: 'Player1',
        showNameInput: false,
        games: [],
        loading: true,
        error: null,
        wsConnected: true,
        onNameSubmit: () => {},
        onNameChange: () => {}
    }
};

export const WithError: Story = {
    args: {
        gameTitle: 'World Conflict',
        maxPlayers: 4,
        playerName: 'Player1',
        showNameInput: false,
        games: [],
        loading: false,
        error: 'Failed to load games. Please try again.',
        wsConnected: false,
        onNameSubmit: () => {},
        onNameChange: () => {},
        onRetry: () => {
            console.log('Retry clicked');
        }
    }
};

export const NoGames: Story = {
    args: {
        gameTitle: 'World Conflict',
        maxPlayers: 4,
        playerName: 'Player1',
        showNameInput: false,
        games: [],
        loading: false,
        error: null,
        wsConnected: true,
        onNameSubmit: () => {},
        onNameChange: () => {},
        onCreateGame: () => {
            console.log('Create game clicked');
        },
        onbackHome: () => {},
        onhowToPlay: () => {}
    }
};
