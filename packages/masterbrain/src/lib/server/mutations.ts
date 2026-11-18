import type { ColorIndex, GameRecord } from '$lib/game/types';
import {
    applyScoreForBoard,
    enforceScoreDeadlines,
    lockRandomSecret,
    lockSecret,
    setSecretDraft,
    submitGuess
} from '$lib/game/logic';

export function mutationSetSecret(game: GameRecord, pegs: ColorIndex[]): GameRecord {
    return {
        ...game,
        masterbrain: setSecretDraft(game.masterbrain, pegs),
        lastUpdateAt: Date.now()
    };
}

export function mutationLockSecret(game: GameRecord, now = Date.now()): GameRecord {
    return {
        ...game,
        masterbrain: lockSecret(game.masterbrain, now),
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

export function mutationLockRandomSecret(game: GameRecord, now = Date.now()): GameRecord {
    return {
        ...game,
        masterbrain: lockRandomSecret(game.masterbrain, now),
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

export function mutationGuess(game: GameRecord, slot: number, pegs: ColorIndex[], now = Date.now()): GameRecord {
    let g = enforceScoreDeadlines(game, now);
    // A guess can arrive as the match ends: the game was already finished, or
    // scoring an overdue guess just finished it. Keep the finished record.
    if (g.status === 'COMPLETED') return g;
    g = submitGuess(g, slot, pegs, now);
    const master = g.players.find(p => p.slotIndex === g.masterSlotIndex);
    if (master?.isAI) {
        g = applyScoreForBoard(g, slot, now);
    }
    return g;
}

export function mutationScore(game: GameRecord, guesserSlot: number, now = Date.now()): GameRecord {
    let g = enforceScoreDeadlines(game, now);
    if (!g.masterbrain.boards.find(b => b.slotIndex === guesserSlot)?.pending) {
        return g;
    }
    return applyScoreForBoard(g, guesserSlot, now);
}

export function mutationTick(game: GameRecord, now = Date.now()): GameRecord {
    return enforceScoreDeadlines(game, now);
}
