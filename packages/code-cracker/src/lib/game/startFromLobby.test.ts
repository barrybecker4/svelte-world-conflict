import { describe, expect, it } from 'vitest';
import { createInitialCodeCracker } from './logic';
import type { GameRecord, Player } from './types';
import {
    canHostStart,
    canStartAnyway,
    fillEmptySeatsWithMediumAi,
    withNumberedAiNames,
    tryActivateWhenFull
} from './startFromLobby';

function makePending(players: Player[]): GameRecord {
    const now = 1_000_000;
    return {
        gameId: 'g1',
        status: 'PENDING',
        players,
        codeCracker: createInitialCodeCracker(
            { positions: 4, numColors: 4, maxGuesses: 8, autoScoreSeconds: 10 },
            players.filter(p => p.role === 'guesser').map(p => p.slotIndex)
        ),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0
    };
}

const host: Player = {
    slotIndex: 0,
    name: 'Host',
    color: '#ef4444',
    isAI: false,
    role: 'master'
};

const openGuesser: Player = {
    slotIndex: 1,
    name: '',
    color: '#3b82f6',
    isAI: false,
    role: 'guesser'
};

const namedGuesser: Player = {
    slotIndex: 1,
    name: 'G1',
    color: '#3b82f6',
    isAI: false,
    role: 'guesser'
};

describe('startFromLobby', () => {
    it('fillEmptySeatsWithMediumAi fills only empty seats', () => {
        const game = makePending([host, openGuesser, { ...openGuesser, slotIndex: 2, color: '#22c55e' }]);
        fillEmptySeatsWithMediumAi(game);
        expect(game.players[0]).toMatchObject({ name: 'Host', isAI: false });
        expect(game.players[1]).toMatchObject({
            name: 'AI 1 (Medium)',
            isAI: true,
            aiDifficulty: 'medium',
            role: 'guesser'
        });
        expect(game.players[2]).toMatchObject({
            name: 'AI 2 (Medium)',
            isAI: true,
            aiDifficulty: 'medium'
        });
    });

    it('tryActivateWhenFull activates when roster is full', () => {
        const game = makePending([host, namedGuesser]);
        expect(canHostStart(game)).toBe(true);
        expect(tryActivateWhenFull(game, 2_000_000)).toBe(true);
        expect(game.status).toBe('ACTIVE');
        expect(game.lastUpdateAt).toBe(2_000_000);
    });

    it('tryActivateWhenFull does not activate when open seats remain', () => {
        const game = makePending([host, openGuesser]);
        expect(canHostStart(game)).toBe(false);
        expect(canStartAnyway(game)).toBe(true);
        expect(tryActivateWhenFull(game, 2_000_000)).toBe(false);
        expect(game.status).toBe('PENDING');
    });

    it('canStartAnyway is false when roster is already full', () => {
        const game = makePending([host, namedGuesser]);
        expect(canStartAnyway(game)).toBe(false);
    });
});

describe('withNumberedAiNames', () => {
    const ai = (slotIndex: number, aiDifficulty: 'easy' | 'medium' | 'hard'): Player => ({
        slotIndex,
        name: 'AI',
        color: '#000',
        isAI: true,
        aiDifficulty,
        role: 'guesser'
    });

    it('keeps a lone AI unnumbered', () => {
        expect(withNumberedAiNames([host, ai(1, 'easy')]).map(p => p.name)).toEqual(['Host', 'AI (Easy)']);
    });

    it('numbers several AIs in slot order so same-difficulty seats differ', () => {
        expect(
            withNumberedAiNames([host, ai(1, 'easy'), namedGuesser, ai(3, 'easy'), ai(4, 'hard')]).map(p => p.name)
        ).toEqual(['Host', 'AI 1 (Easy)', 'G1', 'AI 2 (Easy)', 'AI 3 (Hard)']);
    });
});
