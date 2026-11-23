import { describe, expect, it } from 'vitest';
import { applyScoreForBoard, createInitialCodeCracker, lockSecret, setSecretDraft, submitGuess } from './logic';
import { guesserNavSummary, redactGameForSlot } from './redact';
import type { GameRecord, Player } from './types';

function baseGame(): GameRecord {
    const players: Player[] = [
        { slotIndex: 0, name: 'M', color: '#f00', isAI: false, role: 'master' },
        { slotIndex: 1, name: 'A', color: '#0f0', isAI: false, role: 'guesser' },
        { slotIndex: 2, name: 'B', color: '#00f', isAI: false, role: 'guesser' }
    ];
    const now = 1000;
    let mb = createInitialCodeCracker({ positions: 3, numColors: 3 }, [1, 2]);
    mb = lockSecret(setSecretDraft(mb, [0, 1, 2]), now);
    return {
        gameId: 'g',
        status: 'ACTIVE',
        players,
        codeCracker: mb,
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0
    };
}

describe('redactGameForSlot', () => {
    it('hides secret from guessers while active', () => {
        const game = baseGame();
        const g = redactGameForSlot(game, 1);
        expect(g.codeCracker.secret).toEqual([]);
        expect(g.codeCracker.secretLocked).toBe(true);
    });

    it('reveals secret to guessers when completed', () => {
        const game = { ...baseGame(), status: 'COMPLETED' as const };
        expect(redactGameForSlot(game, 1).codeCracker.secret).toEqual([0, 1, 2]);
    });

    it('keeps secret for master', () => {
        const game = baseGame();
        expect(redactGameForSlot(game, 0).codeCracker.secret).toEqual([0, 1, 2]);
    });

    it('strips other guesser rows', () => {
        let game = baseGame();
        game = submitGuess(game, 1, [0, 0, 0], 1000);
        const for2 = redactGameForSlot(game, 2);
        const b1 = for2.codeCracker.boards.find(b => b.slotIndex === 1)!;
        expect(b1.pending).toBeNull();
        expect(b1.guesses).toEqual([]);
        expect(b1.status).toBe('waiting_score');
    });

    it('keeps other guessers progress without their pegs', () => {
        let game = baseGame();
        game = submitGuess(game, 1, [0, 2, 1], 1000);
        game = applyScoreForBoard(game, 1, 1100);
        game = submitGuess(game, 1, [0, 0, 0], 1200);
        const for2 = redactGameForSlot(game, 2);
        const b1 = for2.codeCracker.boards.find(b => b.slotIndex === 1)!;
        expect(b1.guesses).toEqual([]);
        expect(b1.progress).toEqual({ guessCount: 1, last: { black: 1, white: 2 } });

        const nav = guesserNavSummary(for2).find(r => r.slotIndex === 1)!;
        expect(nav.guessCount).toBe(1);
        expect(nav.lastBlack).toBe(1);
        expect(nav.lastWhite).toBe(2);
        expect(nav.status).toBe('waiting_score');
    });

    it('keeps progress in the broadcast payload', () => {
        let game = baseGame();
        game = submitGuess(game, 2, [2, 1, 0], 1000);
        game = applyScoreForBoard(game, 2, 1100);
        const broadcast = redactGameForSlot(game, null);
        const b2 = broadcast.codeCracker.boards.find(b => b.slotIndex === 2)!;
        expect(b2.progress).toEqual({ guessCount: 1, last: { black: 1, white: 2 } });
    });
});
