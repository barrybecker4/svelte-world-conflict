import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import type { GameStorage } from './GameStorage';
import {
    applyExchange,
    applyPass,
    applyPlace,
    applyTurnTimeoutPass
} from '$lib/game/play/apply';
import type { GameRecord, PlacementTile } from '$lib/game/types';

export type MutateOutcome =
    | { kind: 'success'; game: GameRecord }
    | { kind: 'rejected'; reason: string; invalidWords?: string[] }
    | { kind: 'error'; status: number; error: string };

async function mutateWithRetry(
    storage: Pick<GameStorage, 'loadGame' | 'saveGame'>,
    gameId: string,
    apply: (
        game: GameRecord,
        now: number
    ) => { ok: true } | { ok: false; reason: string; invalidWords?: string[] }
): Promise<MutateOutcome> {
    const outcome = await mutateGameRecordWithRetry({
        storage,
        gameId,
        prepare: (game, now) => {
            applyTurnTimeoutPass(game, now);
        },
        apply: (game, now) => {
            const result = apply(game, now);
            if (!result.ok) {
                return {
                    ok: false as const,
                    reason: result.reason,
                    details: result.invalidWords ? { invalidWords: result.invalidWords } : undefined
                };
            }
            return { ok: true as const };
        }
    });

    if (outcome.kind === 'rejected') {
        const invalidWords = outcome.details?.invalidWords;
        return {
            kind: 'rejected',
            reason: outcome.reason,
            invalidWords: Array.isArray(invalidWords) ? (invalidWords as string[]) : undefined
        };
    }
    if (outcome.kind === 'error') {
        return { kind: 'error', status: outcome.status, error: outcome.error };
    }
    return { kind: 'success', game: outcome.game };
}

export function placeWithRetry(
    storage: Pick<GameStorage, 'loadGame' | 'saveGame'>,
    gameId: string,
    slot: number,
    placements: PlacementTile[]
): Promise<MutateOutcome> {
    return mutateWithRetry(storage, gameId, (game, now) => {
        const r = applyPlace(game, slot, placements, now);
        return r.ok ? { ok: true } : { ok: false, reason: r.reason, invalidWords: r.invalidWords };
    });
}

export function passWithRetry(
    storage: Pick<GameStorage, 'loadGame' | 'saveGame'>,
    gameId: string,
    slot: number
): Promise<MutateOutcome> {
    return mutateWithRetry(storage, gameId, (game, now) => {
        const r = applyPass(game, slot, now);
        return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    });
}

export function exchangeWithRetry(
    storage: Pick<GameStorage, 'loadGame' | 'saveGame'>,
    gameId: string,
    slot: number,
    tileIds: string[]
): Promise<MutateOutcome> {
    return mutateWithRetry(storage, gameId, (game, now) => {
        const r = applyExchange(game, slot, tileIds, now);
        return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    });
}
