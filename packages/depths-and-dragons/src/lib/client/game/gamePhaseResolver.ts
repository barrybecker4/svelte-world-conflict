import type { GameRecord } from '@dnd/game-core/types';
import { isDmTurnInProgress } from '$lib/client/dmTurnClient';

export type UiPhase = 'loading' | 'waiting' | 'pickPlayer' | 'playing' | 'error';

export type LoadGamePhaseAction =
    | { type: 'pending'; savedSlot: number | null }
    | { type: 'applyPlaying'; game: GameRecord }
    | { type: 'noop' }
    | { type: 'waitingToPlay'; slot: number; claimId: string; fullGame: GameRecord }
    | { type: 'rejoin'; fullGame: GameRecord }
    | { type: 'error'; message: string };

export function resolveLoadGamePhase(
    game: GameRecord,
    uiPhase: UiPhase,
    silent: boolean,
    savedSlot: number | null,
    hostSlotIndex: number | null,
    savedClaimId: string | null,
    slotForFetch: number | undefined
): LoadGamePhaseAction {
    if (game.status === 'PENDING') {
        if (silent && (uiPhase === 'playing' || uiPhase === 'pickPlayer')) {
            return { type: 'noop' };
        }
        return { type: 'pending', savedSlot };
    }

    if (game.status === 'ACTIVE' || game.status === 'PAUSED') {
        if (silent && uiPhase === 'playing') {
            return { type: 'applyPlaying', game };
        }
        if (silent && uiPhase === 'waiting') {
            const slot = savedSlot ?? hostSlotIndex ?? 0;
            const claimId = savedClaimId?.trim() || crypto.randomUUID();
            return {
                type: 'waitingToPlay',
                slot,
                claimId,
                fullGame: game
            };
        }
        return { type: 'rejoin', fullGame: game };
    }

    if (!silent) {
        return { type: 'error', message: `Unexpected game status: ${game.status}` };
    }
    return { type: 'noop' };
}

export function shouldFetchFullGame(
    game: GameRecord,
    slotForFetch: number | undefined,
    action: LoadGamePhaseAction
): boolean {
    if (slotForFetch === undefined) return false;
    if (action.type === 'waitingToPlay' || action.type === 'rejoin') {
        return true;
    }
    return false;
}

export type SyncPollContext = {
    uiPhase: UiPhase;
    sessionConnected: boolean;
    playWsConnected: boolean;
    dmPhase: import('$lib/client/dmPhase').DmPhase;
};

export const WAITING_POLL_MS = 2000;
export const DISCONNECT_POLL_MS = 8000;

export function needsSyncPoll(ctx: SyncPollContext): boolean {
    if (ctx.uiPhase === 'waiting') return true;
    if (ctx.uiPhase === 'playing') {
        if (!ctx.sessionConnected && !ctx.playWsConnected) return true;
        if (!ctx.sessionConnected && isDmTurnInProgress(ctx.dmPhase)) return true;
    }
    return false;
}

export function syncPollIntervalMs(ctx: SyncPollContext): number {
    if (ctx.uiPhase === 'waiting') return WAITING_POLL_MS;
    if (ctx.uiPhase === 'playing' && !ctx.sessionConnected && isDmTurnInProgress(ctx.dmPhase)) {
        return 3000;
    }
    return DISCONNECT_POLL_MS;
}
