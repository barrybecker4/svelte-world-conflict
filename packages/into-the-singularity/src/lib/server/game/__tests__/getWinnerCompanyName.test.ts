import { describe, it, expect, vi, afterEach } from 'vitest';
import { getWinnerCompanyName } from '../lifecycle/getWinnerCompanyName';
import type { GameRecord, GameState } from '#lib/game/types.js';

vi.mock('multiplayer-framework/shared', () => ({
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

function gameRecord(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'COMPLETED',
        players: [],
        gameState: null,
        createdAt: 0,
        lastUpdateAt: 0,
        ...overrides
    };
}

describe('getWinnerCompanyName', () => {
    afterEach(() => vi.clearAllMocks());

    it('returns company name from gameState.companies when winnerCompanyId matches', () => {
        const companies = new Map([
            ['winner-id', { id: 'winner-id', name: 'Acme Corp' }],
            ['other-id', { id: 'other-id', name: 'Other' }]
        ]);
        const state = { companies } as unknown as GameState;
        const game = gameRecord({ winnerCompanyId: 'winner-id', gameState: state });
        expect(getWinnerCompanyName(game)).toBe('Acme Corp');
    });

    it('returns null when winnerCompanyId is missing', () => {
        const game = gameRecord();
        expect(getWinnerCompanyName(game)).toBe(null);
    });

    it('returns player name from players when company not in gameState', () => {
        const game = gameRecord({
            winnerCompanyId: 'co1',
            gameState: { companies: new Map() } as unknown as GameState,
            players: [
                { playerId: 'p1', companyId: 'co1', name: 'Alice', isAI: false, joinedAt: 0 },
                { playerId: 'p2', companyId: 'co2', name: 'Bob', isAI: false, joinedAt: 0 }
            ]
        });
        expect(getWinnerCompanyName(game)).toBe('Alice');
    });

    it('returns null when neither companies nor players have winner name', () => {
        const game = gameRecord({
            winnerCompanyId: 'missing-id',
            gameState: { companies: new Map([['other', { id: 'other', name: 'Other' }]]) } as unknown as GameState,
            players: [{ playerId: 'p1', companyId: 'other', name: 'Bob', isAI: false, joinedAt: 0 }]
        });
        expect(getWinnerCompanyName(game)).toBe(null);
    });
});
