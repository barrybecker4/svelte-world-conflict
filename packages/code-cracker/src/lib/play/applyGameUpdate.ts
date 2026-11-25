import type { GameRecord } from '#lib/game/types.js';
import { shouldCelebrateCrack } from '#lib/client/crackedRow.js';
import { nextFocusedSlot } from '#lib/client/winnerPresentation.js';
import { isStaleUpdate } from '#lib/client/staleUpdate.js';
import { phaseFromStatus, type PlayPhase } from './playHelpers.js';

export type ApplyGameUpdateInput = {
    current: GameRecord | null;
    next: GameRecord;
    prevLocked: boolean;
    focusedSlot: number | null;
};

export type ApplyGameUpdateResult = {
    skipped: boolean;
    game: GameRecord;
    prevLocked: boolean;
    focusedSlot: number | null;
    phase: PlayPhase;
    showLockNotice: boolean;
    celebrate: boolean;
    rememberHostSlot: number | null;
};

/** Pure decision layer for applying a fetched/mutated game snapshot to local UI state. */
export function planGameUpdate(input: ApplyGameUpdateInput): ApplyGameUpdateResult {
    const { current, next, prevLocked, focusedSlot } = input;
    if (current && isStaleUpdate(current, next)) {
        return {
            skipped: true,
            game: current,
            prevLocked,
            focusedSlot,
            phase: phaseFromStatus(current.status),
            showLockNotice: false,
            celebrate: false,
            rememberHostSlot: null
        };
    }

    const previousStatus = current?.status ?? null;
    const wasLocked = prevLocked;
    return {
        skipped: false,
        game: next,
        prevLocked: next.codeCracker.secretLocked,
        focusedSlot: nextFocusedSlot({
            previousStatus,
            status: next.status,
            winnerSlotIndex: next.codeCracker.winnerSlotIndex,
            noWinner: next.codeCracker.noWinner,
            focusedSlot,
            boards: next.codeCracker.boards
        }),
        phase: phaseFromStatus(next.status),
        showLockNotice: !wasLocked && next.codeCracker.secretLocked && next.status === 'ACTIVE',
        celebrate: shouldCelebrateCrack({
            previousStatus,
            status: next.status,
            noWinner: next.codeCracker.noWinner,
            winnerSlotIndex: next.codeCracker.winnerSlotIndex
        }),
        rememberHostSlot: next.status === 'PENDING' ? next.hostSlotIndex : null
    };
}
