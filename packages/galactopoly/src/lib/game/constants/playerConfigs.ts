import type { Player, TokenType } from '#lib/game/entities/gameTypes.js';

export interface PlayerColorConfig {
    slotIndex: number;
    defaultName: string;
    color: string;
    token: TokenType;
}

/**
 * Seat colors for banners, dice, and token fills.
 * Nudged away from property-set hues (crimson/royal/forest/gold/medium-purple)
 * so colored tokens stay distinguishable on matching property banners.
 */
export const PLAYER_CONFIGS: PlayerColorConfig[] = [
    {
        slotIndex: 0,
        defaultName: 'Player 1',
        color: '#e11d48', // Rose (vs property red #dc143c)
        token: 'crescent-moon'
    },
    {
        slotIndex: 1,
        defaultName: 'Player 2',
        color: '#1d4ed8', // Deep blue (vs property blue #4169e1)
        token: 'star-4'
    },
    {
        slotIndex: 2,
        defaultName: 'Player 3',
        color: '#0f766e', // Teal (vs property green #228b22)
        token: 'star-5'
    },
    {
        slotIndex: 3,
        defaultName: 'Player 4',
        color: '#eab308', // Bright yellow (vs property gold #ffd700; readable on turn banners)
        token: 'rocket'
    },
    {
        slotIndex: 4,
        defaultName: 'Player 5',
        color: '#7c3aed', // Violet (vs property purple #9370db)
        token: 'astronaut'
    },
    {
        slotIndex: 5,
        defaultName: 'Player 6',
        color: '#db2777', // Pink (no property-set collision)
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
