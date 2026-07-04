export { TEST_PLAYERS, TIMEOUTS, WAITING_ROOM_TIMEOUTS } from 'e2e-shared/constants/test-players';

export const GAME_SETTINGS = {
    SOLO: {
        maxPlayers: 1,
        difficulty: 'easy' as const,
        totalRounds: 1
    },
    DUO: {
        maxPlayers: 2,
        difficulty: 'easy' as const,
        totalRounds: 1
    },
    QUINT: {
        maxPlayers: 5,
        difficulty: 'easy' as const,
        totalRounds: 1
    }
};
