import { describe, expect, it } from 'vitest';
import { createInitialCodeCracker, lockSecret, setSecretDraft, submitGuess } from './logic';
import { redactGameForSlot } from './redact';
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
});
