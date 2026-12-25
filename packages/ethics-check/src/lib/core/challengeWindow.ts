import { CHALLENGE_WINDOW_MS } from './constants';
import type { EthicsGameState, GameRecord, Player } from './types';

function namedPlayers(game: GameRecord): Player[] {
    return game.players.filter(p => p.name.trim());
}

function occupiedSlots(game: GameRecord): number[] {
    return namedPlayers(game).map(p => p.slotIndex);
}

function handOf(state: EthicsGameState, slot: number): string[] {
    return state.hands[String(slot)] ?? [];
}

export function canChallenge(game: GameRecord, actorSlot: number): boolean {
    const state = game.ethicsState;
    const a = state.active;
    if (!a || a.answeringSlot === null) return false;
    if (handOf(state, actorSlot).length === 1) return false;
    if (handOf(state, a.answeringSlot).length === 1) return false;
    if (actorSlot === a.answeringSlot) return false;
    // A matching answer already scored; the asking player has nothing to contest.
    if (actorSlot === a.askingSlot && a.matched === true) return false;
    return true;
}

export function eligibleChallengers(game: GameRecord): number[] {
    return occupiedSlots(game).filter(slot => canChallenge(game, slot));
}

export function remainingUndecidedChallengers(game: GameRecord): number[] {
    const passed = game.ethicsState.active?.challengePassedSlots ?? [];
    return eligibleChallengers(game).filter(slot => !passed.includes(slot));
}

export function allEligibleChallengersPassed(game: GameRecord): boolean {
    const eligible = eligibleChallengers(game);
    const passed = game.ethicsState.active?.challengePassedSlots ?? [];
    return eligible.length > 0 && eligible.every(slot => passed.includes(slot));
}

export function anyoneCanChallenge(game: GameRecord): boolean {
    return occupiedSlots(game).some(slot => canChallenge(game, slot));
}

/**
 * When exactly one eligible challenger remains undecided, start a 20s deadline
 * even if lobby timers are off. Timed games take the earlier of the existing
 * phase deadline and now + 20s.
 */
export function syncLastPlayerChallengeDeadline(game: GameRecord, now: number): void {
    if (game.ethicsState.phase !== 'CHALLENGE_WINDOW') return;
    const remaining = remainingUndecidedChallengers(game);
    if (remaining.length !== 1) return;

    const deadline = now + CHALLENGE_WINDOW_MS;
    const current = game.ethicsState.phaseEndsAt;
    if (current <= 0) {
        game.ethicsState.phaseEndsAt = deadline;
        return;
    }
    game.ethicsState.phaseEndsAt = Math.min(current, deadline);
}
