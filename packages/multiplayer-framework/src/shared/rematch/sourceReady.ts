import type { RematchGameRecordLike, RematchGameStateLike } from './types';

/** Arena `finished` plus party `RESULTS` (Word Shake shows scores before status flips). */
const FINISHED_PLAY_PHASES = new Set(['finished', 'RESULTS']);

export type GetRematchPlayPhase<TGame extends RematchGameRecordLike = RematchGameRecordLike> = (
    game: TGame
) => string | undefined;

export function defaultRematchPlayPhase(game: RematchGameRecordLike): string | undefined {
    return game.gameState?.phase;
}

export function isFinishedRematchPhase(phase: string | undefined): boolean {
    return phase !== undefined && FINISHED_PLAY_PHASES.has(phase);
}

/**
 * True when rematch is allowed.
 * Party games: status COMPLETED, or ACTIVE with play phase RESULTS.
 * Arena games: Pages KV can still be ACTIVE while clients already see phase finished
 * (room finish writes its own KV and the shared store, then clears room storage).
 */
export function isRematchSourceReady<TGame extends RematchGameRecordLike>(
    game: TGame,
    getPlayPhase?: GetRematchPlayPhase<TGame>
): boolean {
    if (game.status === 'COMPLETED') return true;
    const phase = (getPlayPhase ?? defaultRematchPlayPhase)(game);
    return game.status === 'ACTIVE' && isFinishedRematchPhase(phase);
}

/** Mutate an ACTIVE+finished record to COMPLETED so rematch linking / storage stay consistent. */
export function promoteFinishedToCompleted<TGame extends RematchGameRecordLike>(
    game: TGame,
    now = Date.now(),
    getPlayPhase?: GetRematchPlayPhase<TGame>
): boolean {
    if (game.status === 'COMPLETED') return false;
    const phase = (getPlayPhase ?? defaultRematchPlayPhase)(game);
    if (game.status !== 'ACTIVE' || !isFinishedRematchPhase(phase)) return false;
    game.status = 'COMPLETED';
    game.lastUpdateAt = now;
    return true;
}

/**
 * When Pages/Shared still has ACTIVE mid-game state, trust a seated client's finished snapshot
 * (same trust model as local `/complete`) so rematch can proceed.
 */
export function applyClientFinishedGameState(
    game: RematchGameRecordLike,
    clientGameState: RematchGameStateLike | Record<string, unknown> | null | undefined,
    now = Date.now()
): boolean {
    if (!clientGameState || typeof clientGameState !== 'object') return false;
    if (game.status === 'COMPLETED') return false;
    if (game.status !== 'ACTIVE' && game.status !== 'PENDING') return false;
    if ((clientGameState as RematchGameStateLike).phase !== 'finished') return false;

    game.gameState = clientGameState as RematchGameStateLike;
    if (Array.isArray((clientGameState as { players?: unknown }).players)) {
        game.players = (clientGameState as { players: RematchGameRecordLike['players'] }).players;
    }
    game.status = 'COMPLETED';
    game.lastUpdateAt = now;
    return true;
}
