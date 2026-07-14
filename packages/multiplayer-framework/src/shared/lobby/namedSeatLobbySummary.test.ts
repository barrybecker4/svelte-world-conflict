import { describe, expect, it } from 'vitest';
import { countSeatedPlayers, gameRecordToNamedSeatLobbySummary } from './namedSeatLobbySummary';

describe('namedSeatLobbySummary', () => {
    it('counts seated players by non-empty trimmed name', () => {
        expect(countSeatedPlayers([{ name: 'A' }, { name: '  ' }, { name: '' }, { name: 'B' }])).toBe(2);
    });

    it('maps a game record to LobbyGameSummary', () => {
        const summary = gameRecordToNamedSeatLobbySummary({
            gameId: 'g1',
            status: 'PENDING',
            players: [{ name: 'Alice' }, { name: '' }],
            maxPlayers: 4,
            createdAt: 100
        });
        expect(summary).toEqual({
            gameId: 'g1',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 4,
            createdAt: 100,
            players: [{ name: 'Alice' }, { name: '' }]
        });
    });
});
