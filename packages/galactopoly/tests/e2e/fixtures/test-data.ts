/**
 * Test data and constants for Galactopoly e2e tests
 */

export const TEST_PLAYERS = {
    PLAYER1: 'TestPlayer1',
    PLAYER2: 'TestPlayer2',
    PLAYER3: 'TestPlayer3',
    PLAYER4: 'TestPlayer4',
    PLAYER5: 'TestPlayer5',
    PLAYER6: 'TestPlayer6'
};

export const AI_PLAYER_NAME = 'AI Player';

export const GAME_SETTINGS = {
    DEFAULT: {
        planetsCostMultiple: 1.0,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: false,
        hyperwarpPassingAmount: 200,
        randomPropertyDistribution: false,
        randomTurnOrder: true
    },
    QUICK: {
        planetsCostMultiple: 1.0,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: false,
        hyperwarpPassingAmount: 200,
        randomPropertyDistribution: false,
        randomTurnOrder: true
    },
    COMPLETE_GAME: {
        planetsCostMultiple: 1.0,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: false,
        hyperwarpPassingAmount: 200,
        randomPropertyDistribution: true,
        randomTurnOrder: true
    }
};

export const SLOT_TYPES = {
    SET: 'Set',
    OPEN: 'Open',
    AI: 'AI',
    Disabled: 'Disabled'
} as const;

export const TIMEOUTS = {
    GAME_LOAD: 15000,
    AI_TURN: 20000,
    TURN_TRANSITION: 15000,
    ELEMENT_LOAD: 5000,
    WEBSOCKET_CONNECT: 10000,
    STATE_SYNC: 1000
};

export const WAITING_ROOM_TIMEOUTS = {
    PLAYER_JOIN: 5000,
    WEBSOCKET_UPDATE: 3000,
    START_BUTTON: 2000
};

export const TEST_SCENARIOS = {
    TWO_HUMANS: {
        description: 'Two humans in slots 0-1',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'Open', player: 'PLAYER2' },
            { type: 'Disabled', player: null },
            { type: 'Disabled', player: null }
        ]
    },
    HUMAN_VS_AI: {
        description: 'Human vs AI',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'AI', player: null },
            { type: 'Disabled', player: null },
            { type: 'Disabled', player: null }
        ]
    },
    THREE_PLAYERS: {
        description: 'Three players (2 human + 1 AI)',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'Open', player: 'PLAYER2' },
            { type: 'AI', player: null },
            { type: 'Disabled', player: null }
        ]
    },
    FOUR_PLAYERS: {
        description: 'Four players (all human)',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'Open', player: 'PLAYER2' },
            { type: 'Open', player: 'PLAYER3' },
            { type: 'Open', player: 'PLAYER4' }
        ]
    },
    MIXED_HUMAN_AI: {
        description: 'Mixed human and AI',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'Open', player: 'PLAYER2' },
            { type: 'AI', player: null },
            { type: 'AI', player: null }
        ]
    }
};
