import type { QDayState } from './types';

export function createInitialState(gameId: string, seed = 1): QDayState {
    return {
        gameId,
        seed,
        sequence: 0,
        epoch: 0,
        quantumLevel: 0,
        phase: 'planning'
    };
}
