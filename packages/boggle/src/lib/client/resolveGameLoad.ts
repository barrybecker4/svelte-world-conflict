import type { GameRecord } from '$lib/game/types';

export type GameUiPhase = 'loading' | 'waiting' | 'playing' | 'completed' | 'error';
export type GamePollMode = 'waiting' | 'playing' | 'none';

export type ResolvedGameLoad =
    | { kind: 'skip' }
    | { kind: 'error'; message: string }
    | {
          kind: 'loaded';
          game: GameRecord;
          slotIndex: number | null;
          uiPhase: GameUiPhase;
          pollMode: GamePollMode;
      };

export function resolveGameLoad(input: {
    data: GameRecord;
    slotIndex: number | null;
    currentUiPhase: GameUiPhase;
    silent: boolean;
}): ResolvedGameLoad {
    const { data, slotIndex, currentUiPhase, silent } = input;

    if (data.status === 'PENDING') {
        if (silent && (currentUiPhase === 'playing' || currentUiPhase === 'completed')) {
            return { kind: 'skip' };
        }
        return {
            kind: 'loaded',
            game: data,
            slotIndex,
            uiPhase: 'waiting',
            pollMode: 'waiting'
        };
    }

    if (data.status === 'ACTIVE') {
        return {
            kind: 'loaded',
            game: data,
            slotIndex,
            uiPhase: 'playing',
            pollMode: 'playing'
        };
    }

    if (data.status === 'COMPLETED') {
        return {
            kind: 'loaded',
            game: data,
            slotIndex,
            uiPhase: 'completed',
            pollMode: 'none'
        };
    }

    if (!silent) {
        return { kind: 'error', message: `Unexpected status: ${data.status}` };
    }
    return { kind: 'skip' };
}
