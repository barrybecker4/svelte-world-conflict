export const TEST_PLAYERS = {
    PLAYER1: 'HostPlayer',
    PLAYER2: 'GuestPlayer',
    PLAYER3: 'ThirdPlayer'
};

export const GAME_SETTINGS = {
    SOLO: {
        maxPlayers: 1,
        playMode: 'async' as const,
        hintsEnabled: false,
        turnSeconds: null as number | null
    },
    DUO: {
        maxPlayers: 2,
        playMode: 'turn' as const,
        hintsEnabled: false,
        turnSeconds: null as number | null
    },
    TRIO: {
        maxPlayers: 3,
        playMode: 'turn' as const,
        hintsEnabled: false,
        turnSeconds: null as number | null
    },
    QUINT: {
        maxPlayers: 5,
        playMode: 'turn' as const,
        hintsEnabled: false,
        turnSeconds: null as number | null
    }
};

export const TIMEOUTS = {
    GAME_LOAD: 30000,
    LOBBY: 30000
};
