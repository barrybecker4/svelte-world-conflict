import {
    DEFAULT_TURN_SECONDS,
    MAX_TURN_SECONDS,
    MIN_TURN_SECONDS,
    TURN_SECONDS_STEP
} from './constants';
import type { GameRecord, Seat } from './types';

export function normalizeTurnSeconds(raw: unknown): number {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n)) return DEFAULT_TURN_SECONDS;
    const stepped = Math.round(n / TURN_SECONDS_STEP) * TURN_SECONDS_STEP;
    return Math.min(MAX_TURN_SECONDS, Math.max(MIN_TURN_SECONDS, stepped));
}

function currentSeatPlayer(game: GameRecord) {
    const seat = game.barricade.currentPlayer;
    return game.players.find(p => p.slotIndex === seat);
}

/** Arm or clear the turn deadline for the seat currently on the clock. */
export function armTurnTimer(game: GameRecord, now: number): void {
    if (game.status !== 'ACTIVE' || game.barricade.winner !== null || game.barricade.phase === 'done') {
        game.turnEndsAt = null;
        return;
    }
    const player = currentSeatPlayer(game);
    if (!player || player.isAI) {
        game.turnEndsAt = null;
        return;
    }
    const secs = normalizeTurnSeconds(game.turnSeconds ?? DEFAULT_TURN_SECONDS);
    game.turnSeconds = secs;
    game.turnEndsAt = now + secs * 1000;
}

/**
 * If the current human turn has expired, the opponent wins.
 * Returns true when a timeout loss was applied.
 */
export function applyTurnTimeoutIfDue(game: GameRecord, now: number): boolean {
    if (game.status !== 'ACTIVE' || game.barricade.winner !== null || game.barricade.phase === 'done') {
        return false;
    }
    const player = currentSeatPlayer(game);
    if (!player || player.isAI) return false;

    if (game.turnEndsAt == null) {
        armTurnTimer(game, now);
        return false;
    }
    if (now < game.turnEndsAt) return false;

    const loser = game.barricade.currentPlayer;
    const winner = (loser === 0 ? 1 : 0) as Seat;
    game.barricade = {
        ...game.barricade,
        winner,
        phase: 'done'
    };
    game.currentPlayerSlot = game.barricade.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    game.status = 'COMPLETED';
    game.turnEndsAt = null;
    return true;
}
