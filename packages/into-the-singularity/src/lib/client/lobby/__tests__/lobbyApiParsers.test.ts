import { describe, it, expect } from 'vitest';
import type { GameCreatedPayload } from '../lobbyTypes';
import {
    parseGamesListResponse,
    mergeOptimisticGame,
    parseJoinResponse,
    parseCreateGameResponse,
    getCompanyNameFromPayload
} from '../lobbyApiParsers';

describe('parseGamesListResponse', () => {
    it('returns empty array when data is not a record', () => {
        expect(parseGamesListResponse(null)).toEqual([]);
        expect(parseGamesListResponse(42)).toEqual([]);
    });

    it('returns empty array when games is not an array', () => {
        expect(parseGamesListResponse({})).toEqual([]);
        expect(parseGamesListResponse({ games: null })).toEqual([]);
    });

    it('returns games array when valid', () => {
        const games = [{ gameId: 'g1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 100 }];
        expect(parseGamesListResponse({ games })).toEqual(games);
    });
});

describe('mergeOptimisticGame', () => {
    it('returns games unchanged when no optimistic game', () => {
        const games = [{ gameId: 'g1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 100 }];
        expect(mergeOptimisticGame(games, undefined)).toBe(games);
    });

    it('prepends optimistic game when not in list', () => {
        const games = [{ gameId: 'g1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 100 }];
        const optimistic = { gameId: 'g2', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 200 };
        const result = mergeOptimisticGame(games, optimistic);
        expect(result).toHaveLength(2);
        expect(result[0].gameId).toBe('g2');
    });

    it('returns games unchanged when optimistic already in list', () => {
        const games = [{ gameId: 'g1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 100 }];
        const result = mergeOptimisticGame(games, games[0]);
        expect(result).toBe(games);
    });
});

describe('parseJoinResponse', () => {
    it('returns playerId and playerSlotIndex from valid response', () => {
        const data = { playerId: 'pid-1', playerSlotIndex: 0 };
        expect(parseJoinResponse(data, 1)).toEqual({ playerId: 'pid-1', playerSlotIndex: 0 });
    });

    it('uses slotIndex param when playerSlotIndex missing', () => {
        const data = { playerId: 'p1' };
        expect(parseJoinResponse(data, 2)).toEqual({ playerId: 'p1', playerSlotIndex: 2 });
    });

    it('throws when data is not a record', () => {
        expect(() => parseJoinResponse(null, 0)).toThrow('Invalid join response');
    });
});

describe('parseCreateGameResponse', () => {
    it('returns gameId, playerId, playerSlotIndex from valid response', () => {
        const data = { gameId: 'g1', playerId: 'p1', playerSlotIndex: 0 };
        expect(parseCreateGameResponse(data)).toEqual({ gameId: 'g1', playerId: 'p1', playerSlotIndex: 0 });
    });

    it('returns defaults for missing fields', () => {
        expect(parseCreateGameResponse({})).toEqual({ gameId: '', playerId: '', playerSlotIndex: 0 });
    });

    it('throws when data is not a record', () => {
        expect(() => parseCreateGameResponse(null)).toThrow('Invalid create game response');
    });
});

describe('getCompanyNameFromPayload', () => {
    it('returns company name from playerSetup', () => {
        const payload = {
            playerSetup: { companyName: 'Acme' },
            playerSlots: [],
            config: {}
        } as unknown as GameCreatedPayload;
        expect(getCompanyNameFromPayload(payload)).toBe('Acme');
    });

    it('returns Player when companyName missing', () => {
        const payload = { playerSetup: {}, playerSlots: [], config: {} } as unknown as GameCreatedPayload;
        expect(getCompanyNameFromPayload(payload)).toBe('Player');
    });

    it('returns Player when trimmed companyName is empty', () => {
        const payload = {
            playerSetup: { companyName: '   ' },
            playerSlots: [],
            config: {}
        } as unknown as GameCreatedPayload;
        expect(getCompanyNameFromPayload(payload)).toBe('Player');
    });
});
