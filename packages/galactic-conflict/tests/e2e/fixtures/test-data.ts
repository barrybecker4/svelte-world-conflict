/**
 * Test data and constants for galactic-conflict e2e tests
 */

export const TEST_PLAYERS = {
    PLAYER1: 'TestPlayer1',
    PLAYER2: 'TestPlayer2',
    PLAYER3: 'TestPlayer3',
    PLAYER4: 'TestPlayer4',
    PLAYER5: 'TestPlayer5',
    PLAYER6: 'TestPlayer6',
    PLAYER7: 'TestPlayer7'
};

// Generic AI player name used when creating games via API
export const AI_PLAYER_NAME = 'AI Player';

export const GAME_SETTINGS = {
    DEFAULT: {
        durationMinutes: 5,
        neutralPlanetCount: 8
    },
    QUICK: {
        durationMinutes: 1, // 1 minute games for fast tests
        neutralPlanetCount: 2 // Fewer planets for simplicity
    },
    COMPLETE_GAME: {
        durationMinutes: 1, // 1 minute for test completion
        neutralPlanetCount: 12 // More planets for more targets
    }
};

export const SLOT_TYPES = {
    SET: 'Set', // Human player (current player)
    OPEN: 'Open', // Open for another human
    AI: 'AI', // AI player
    OFF: 'Off' // Inactive slot
} as const;

export const TIMEOUTS = {
    GAME_LOAD: 10000,
    GAME_COMPLETION: 90000, // Wait for 1-minute game to complete + buffer
    ELEMENT_LOAD: 5000,
    WEBSOCKET_CONNECT: 10000,
    STATE_SYNC: 3000
};

export const WAITING_ROOM_TIMEOUTS = {
    PLAYER_JOIN: 5000, // Wait for player to join
    WEBSOCKET_UPDATE: 3000, // Wait for WebSocket propagation
    START_BUTTON: 2000 // Wait for start button to enable
};

export const TEST_SCENARIOS = {
    TWO_HUMANS: {
        description: 'Two humans in slots 0-1',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'Open', player: 'PLAYER2' },
            { type: 'Off', player: null },
            { type: 'Off', player: null }
        ]
    },
    HUMAN_VS_AI: {
        description: 'Human vs AI',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'AI', player: null },
            { type: 'Off', player: null },
            { type: 'Off', player: null }
        ]
    },
    THREE_PLAYERS: {
        description: 'Three players (2 human + 1 AI)',
        slots: [
            { type: 'Set', player: 'PLAYER1' },
            { type: 'Open', player: 'PLAYER2' },
            { type: 'AI', player: null },
            { type: 'Off', player: null }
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
    }
};
