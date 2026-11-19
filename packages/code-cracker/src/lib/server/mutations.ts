import type { ColorIndex, GameRecord } from '#lib/game/types.js';
import {
    applyScoreForBoard,
    enforceScoreDeadlines,
    lockRandomSecret,
    lockSecret,
    resignSeat,
    setSecretDraft,
    submitGuess
} from '#lib/game/logic.js';

export function mutationSetSecret(game: GameRecord, pegs: ColorIndex[]): GameRecord {
    return {
        ...game,
        codeCracker: setSecretDraft(game.codeCracker, pegs),
        lastUpdateAt: Date.now()
    };
}

export function mutationLockSecret(game: GameRecord, now = Date.now()): GameRecord {
    return {
        ...game,
        codeCracker: lockSecret(game.codeCracker, now),
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

export function mutationLockRandomSecret(game: GameRecord, now = Date.now()): GameRecord {
    return {
        ...game,
        codeCracker: lockRandomSecret(game.codeCracker, now),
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
    if (!g.codeCracker.boards.find(b => b.slotIndex === guesserSlot)?.pending) {
        return g;
    }
    return applyScoreForBoard(g, guesserSlot, now);
}

export function mutationTick(game: GameRecord, now = Date.now()): GameRecord {
    return enforceScoreDeadlines(game, now);
}

export function mutationResign(game: GameRecord, slot: number, now = Date.now()): GameRecord {
    const g = enforceScoreDeadlines(game, now);
    if (g.status === 'COMPLETED') return g;
    const player = g.players.find(p => p.slotIndex === slot);
    if (player?.role === 'guesser') {
        const board = g.codeCracker.boards.find(b => b.slotIndex === slot);
        if (board && (board.status === 'eliminated' || board.status === 'solved')) return g;
    }
    return resignSeat(g, slot, now);
}
