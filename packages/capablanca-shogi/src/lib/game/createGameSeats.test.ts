import { describe, expect, it } from 'vitest';
import { applyCreatorNameToSeats } from './createGameSeats.js';
import type { CreateGameSeat } from '#lib/GameApiClient.js';

describe('applyCreatorNameToSeats', () => {
    it('fills an empty human name after the first-time name prompt (open opponent)', () => {
        const pending: CreateGameSeat[] = [{ kind: 'human', name: '' }, { kind: 'open' }];
        expect(applyCreatorNameToSeats(pending, 'Ada')).toEqual([
            { kind: 'human', name: 'Ada' },
            { kind: 'open' }
        ]);
    });

    it('fills an empty human name and preserves Easy AI difficulty', () => {
        const pending: CreateGameSeat[] = [
            { kind: 'human', name: '' },
            { kind: 'ai', difficulty: 'easy' }
        ];
        expect(applyCreatorNameToSeats(pending, '  Ada  ')).toEqual([
            { kind: 'human', name: 'Ada' },
            { kind: 'ai', difficulty: 'easy' }
        ]);
    });

    it('fills the human seat when sides are swapped (human is Black)', () => {
        const pending: CreateGameSeat[] = [
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'human', name: '' }
        ];
        expect(applyCreatorNameToSeats(pending, 'Barry')).toEqual([
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'human', name: 'Barry' }
        ]);
    });

    it('overwrites a stale human name with the current creator name', () => {
        const seats: CreateGameSeat[] = [
            { kind: 'human', name: 'Old' },
            { kind: 'ai', difficulty: 'medium' }
        ];
        expect(applyCreatorNameToSeats(seats, 'New')).toEqual([
            { kind: 'human', name: 'New' },
            { kind: 'ai', difficulty: 'medium' }
        ]);
    });
});
