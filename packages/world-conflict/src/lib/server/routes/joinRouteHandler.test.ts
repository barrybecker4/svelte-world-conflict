import { describe, expect, it } from 'vitest';
import { checkShouldAutoStart, findTargetSlot, validateJoinRequest } from './joinRouteHandler';
import type { GameRecord } from '#lib/server/storage/GameStorage.js';

function pendingGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'PENDING',
        players: [],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Open' },
                { slotIndex: 1, type: 'Open' }
            ]
        },
        ...overrides
    } as GameRecord;
}

describe('validateJoinRequest', () => {
    it('rejects missing game id or name', () => {
        expect(validateJoinRequest(undefined, 'Ada', pendingGame()).valid).toBe(false);
        expect(validateJoinRequest('g1', '', pendingGame()).valid).toBe(false);
    });

    it('rejects missing game', () => {
        const result = validateJoinRequest('g1', 'Ada', null);
        expect(result).toEqual({ valid: false, error: 'Game not found', statusCode: 404 });
    });

    it('rejects non-pending games', () => {
        const result = validateJoinRequest('g1', 'Ada', pendingGame({ status: 'ACTIVE' }));
        expect(result.valid).toBe(false);
    });

    it('accepts valid pending join', () => {
        expect(validateJoinRequest('g1', 'Ada', pendingGame()).valid).toBe(true);
    });

    it("rejects the host's Set-slot name even if the host is missing from players", () => {
        const game = pendingGame({
            players: [],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'ChiefOfStaff', customName: 'ChiefOfStaff' },
                    { slotIndex: 1, type: 'Open', name: 'Azure' }
                ]
            }
        });
        expect(validateJoinRequest('g1', 'chiefofstaff', game).valid).toBe(false);
        expect(validateJoinRequest('g1', 'Strategizer', game).valid).toBe(true);
    });
});

describe('findTargetSlot', () => {
    it('assigns preferred open slot', () => {
        const game = pendingGame();
        expect(findTargetSlot(game, 1)).toEqual({ slotIndex: 1 });
    });

    it('rejects taken preferred slot', () => {
        const game = pendingGame({
            players: [{ slotIndex: 1, name: 'Bob' } as GameRecord['players'][number]]
        });
        const result = findTargetSlot(game, 1);
        expect(result).toEqual({ error: 'Slot already taken', statusCode: 400 });
    });

    it('auto-assigns first open slot', () => {
        const game = pendingGame();
        expect(findTargetSlot(game, undefined)).toEqual({ slotIndex: 0 });
    });

    it('auto-assign skips an Open slot that a player already occupies', () => {
        const game = pendingGame({
            players: [{ slotIndex: 0, name: 'Researcher' } as GameRecord['players'][number]]
        });
        expect(findTargetSlot(game, undefined)).toEqual({ slotIndex: 1 });
    });
});

describe('checkShouldAutoStart', () => {
    it('starts when all configured open slots are filled', () => {
        const game = pendingGame();
        const players = [
            { slotIndex: 0, name: 'A' },
            { slotIndex: 1, name: 'B' }
        ] as GameRecord['players'];
        expect(checkShouldAutoStart(game, players)).toBe(true);
    });

    it('does not start while an open slot remains', () => {
        const game = pendingGame();
        const players = [{ slotIndex: 0, name: 'A' }] as GameRecord['players'];
        expect(checkShouldAutoStart(game, players)).toBe(false);
    });
});
