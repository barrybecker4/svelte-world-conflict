export { TEST_PLAYERS, TIMEOUTS, WAITING_ROOM_TIMEOUTS } from 'e2e-shared/constants/test-players';

export const GAME_SETTINGS = {
    SOLO: {
        maxPlayers: 1,
        roundDurationMinutes: 1
    },
    DUO: {
        maxPlayers: 2,
        roundDurationMinutes: 1
    },
    QUINT: {
        maxPlayers: 5,
        roundDurationMinutes: 1
    }
};
