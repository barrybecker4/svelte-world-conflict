import { describe, it, expect } from 'vitest';
import { sortGamesByCreatedAt } from '../lobbyApi';

describe('sortGamesByCreatedAt', () => {
    it('sorts newest first', () => {
        const base = Date.now() - 10000;
        const games = [
            { gameId: 'a', createdAt: base },
            { gameId: 'b', createdAt: base + 5000 },
            { gameId: 'c', createdAt: base + 2000 }
        ];
        const sorted = sortGamesByCreatedAt(games);
        expect(sorted[0].gameId).toBe('b');
        expect(sorted[1].gameId).toBe('c');
        expect(sorted[2].gameId).toBe('a');
    });

    it('does not mutate input', () => {
        const games = [{ gameId: 'a', createdAt: 100 }];
        const sorted = sortGamesByCreatedAt(games);
        expect(sorted).not.toBe(games);
        expect(games[0].gameId).toBe('a');
    });
});
