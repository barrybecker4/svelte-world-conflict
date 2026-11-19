import type { BarricadeState, GameRecord } from '#lib/game/types.js';

export type WireBarricadeUpdate = BarricadeState & {
    status?: GameRecord['status'];
    rematchGameId?: string;
    turnEndsAt?: number | null;
    lastUpdateAt?: number;
};

export function isStaleWireUpdate(incoming: number | undefined, current: number | undefined): boolean {
    return typeof incoming === 'number' && typeof current === 'number' && incoming < current;
}

export function splitWireBarricadeUpdate(raw: WireBarricadeUpdate): {
    state: BarricadeState;
    status?: GameRecord['status'];
    rematchGameId?: string;
    turnEndsAt?: number | null;
    lastUpdateAt?: number;
} {
    const { status, rematchGameId, turnEndsAt, lastUpdateAt, ...state } = raw;
    return {
        state: state as BarricadeState,
        status,
        rematchGameId,
        turnEndsAt,
        lastUpdateAt
    };
}

export function resignedBarricade(state: BarricadeState, resigningSlot: 0 | 1): BarricadeState {
    const winner = (resigningSlot === 0 ? 1 : 0) as 0 | 1;
    return { ...state, winner, phase: 'done' };
}
