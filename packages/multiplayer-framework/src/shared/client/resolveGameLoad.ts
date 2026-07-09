export type GameUiPhase = 'loading' | 'waiting' | 'playing' | 'completed' | 'error';
export type GamePollMode = 'waiting' | 'playing' | 'none';

export type ResolvedGameLoad<TGame extends { status: string }> =
    | { kind: 'skip' }
    | { kind: 'error'; message: string }
    | {
          kind: 'loaded';
          game: TGame;
          slotIndex: number | null;
          uiPhase: GameUiPhase;
          pollMode: GamePollMode;
      };

export function resolveGameLoad<TGame extends { status: string }>(input: {
    data: TGame;
    slotIndex: number | null;
    currentUiPhase: GameUiPhase;
    silent: boolean;
}): ResolvedGameLoad<TGame> {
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
