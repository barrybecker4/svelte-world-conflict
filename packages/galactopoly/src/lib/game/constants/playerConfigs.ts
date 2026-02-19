import type { Player, TokenType } from '$lib/game/entities/gameTypes';

export interface PlayerColorConfig {
    slotIndex: number;
    defaultName: string;
    color: string;
    token: TokenType;
}

export const PLAYER_CONFIGS: PlayerColorConfig[] = [
    {
        slotIndex: 0,
        defaultName: 'Player 1',
        color: '#dc2626', // Red
        token: 'crescent-moon'
    },
    {
        slotIndex: 1,
        defaultName: 'Player 2',
        color: '#2563eb', // Blue
        token: 'star-4'
    },
    {
        slotIndex: 2,
        defaultName: 'Player 3',
        color: '#16a34a', // Green
        token: 'star-5'
    },
    {
        slotIndex: 3,
        defaultName: 'Player 4',
        color: '#ca8a04', // Yellow
        token: 'rocket'
    },
    {
        slotIndex: 4,
        defaultName: 'Player 5',
        color: '#a855f7', // Purple
        token: 'astronaut'
    },
    {
        slotIndex: 5,
        defaultName: 'Player 6',
        color: '#ec4899', // Pink
        token: 'alien'
    }
];

export const TOKEN_NAMES: Record<TokenType, string> = {
    'crescent-moon': 'Crescent Moon',
    'star-4': '4-Pointed Star',
    'star-5': '5-Pointed Star',
    rocket: 'Rocket',
    astronaut: 'Astronaut',
    alien: 'Alien'
};

export function getPlayerConfig(playerSlotIndex: number): PlayerColorConfig {
    return PLAYER_CONFIGS[playerSlotIndex % PLAYER_CONFIGS.length];
}

export function getPlayerColor(playerSlotIndex: number): string {
    return getPlayerConfig(playerSlotIndex).color;
}

export function getPlayerToken(playerSlotIndex: number): TokenType {
    return getPlayerConfig(playerSlotIndex).token;
}

export function createPlayerWithConfig(
    name: string,
    slotIndex: number,
    isAI: boolean = false,
    difficulty?: 'easy' | 'medium' | 'hard'
): Player {
    const config = getPlayerConfig(slotIndex);

    return {
        slotIndex,
        name: name.trim() || config.defaultName,
        color: config.color,
        isAI,
        difficulty,
        token: config.token
    };
}
