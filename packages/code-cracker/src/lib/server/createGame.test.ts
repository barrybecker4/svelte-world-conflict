import { describe, expect, it } from 'vitest';
import {
    buildNewGameRecord,
    normalizeSeat,
    seatToPlayer,
    type CreateGameInput
} from './createGame.js';

describe('normalizeSeat', () => {
    it('accepts open, human, and ai seats', () => {
        expect(normalizeSeat({ kind: 'open' })).toEqual({ kind: 'open' });
        expect(normalizeSeat({ kind: 'human', name: '  Ada  ' })).toEqual({
            kind: 'human',
            name: 'Ada'
        });
        expect(normalizeSeat({ kind: 'ai', difficulty: 'hard' })).toEqual({
            kind: 'ai',
            difficulty: 'hard'
        });
    });

    it('rejects invalid seats', () => {
        expect(normalizeSeat(null)).toBeNull();
        expect(normalizeSeat({ kind: 'human', name: '  ' })).toBeNull();
        expect(normalizeSeat({ kind: 'ai', difficulty: 'legendary' })).toBeNull();
        expect(normalizeSeat({ kind: 'robot' })).toBeNull();
    });
});

describe('seatToPlayer', () => {
    it('maps seat kinds to players', () => {
        expect(seatToPlayer({ kind: 'human', name: 'Ada' }, 0, 'master')).toMatchObject({
            slotIndex: 0,
            name: 'Ada',
            isAI: false,
            role: 'master'
        });
        expect(seatToPlayer({ kind: 'open' }, 1, 'guesser')).toMatchObject({
            name: '',
            isAI: false,
            role: 'guesser'
        });
        expect(seatToPlayer({ kind: 'ai', difficulty: 'easy' }, 2, 'guesser')).toMatchObject({
            name: 'AI (Easy)',
            isAI: true,
            aiDifficulty: 'easy'
        });
    });
});

describe('buildNewGameRecord', () => {
    const baseInput = (): CreateGameInput => ({
        seats: [
            { kind: 'human', name: 'Host' },
            { kind: 'ai', difficulty: 'medium' }
        ],
        masterSlotIndex: 0,
        options: { positions: 4 },
        creatorUserId: null,
        gameId: 'cc-test',
        now: 1_000_000
    });

    it('builds a PENDING game when open seats remain', () => {
        const result = buildNewGameRecord({
            ...baseInput(),
            seats: [
                { kind: 'human', name: 'Host' },
                { kind: 'open' }
            ]
        });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.game.status).toBe('PENDING');
        expect(result.game.hostSlotIndex).toBe(0);
    });

    it('auto-activates when the roster is full', () => {
        const result = buildNewGameRecord(baseInput());
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.game.status).toBe('ACTIVE');
        expect(result.game.codeCracker.boards).toHaveLength(1);
    });

    it('attaches creatorUserId to the host human', () => {
        const result = buildNewGameRecord({
            ...baseInput(),
            creatorUserId: 'user-1'
        });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.game.players[0].userId).toBe('user-1');
    });

    it('rejects invalid master slot', () => {
        expect(
            buildNewGameRecord({
                ...baseInput(),
                masterSlotIndex: 9
            })
        ).toEqual({ ok: false, error: 'Invalid masterSlotIndex', status: 400 });
    });

    it('rejects when there is no human seat', () => {
        expect(
            buildNewGameRecord({
                ...baseInput(),
                seats: [
                    { kind: 'ai', difficulty: 'easy' },
                    { kind: 'ai', difficulty: 'medium' }
                ]
            })
        ).toEqual({
            ok: false,
            error: 'At least one human seat is required',
            status: 400
        });
    });

    it('picks the first named human as host when master is AI', () => {
        const result = buildNewGameRecord({
            ...baseInput(),
            seats: [
                { kind: 'ai', difficulty: 'hard' },
                { kind: 'human', name: 'Host' }
            ],
            masterSlotIndex: 0
        });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.game.masterSlotIndex).toBe(0);
        expect(result.game.hostSlotIndex).toBe(1);
        expect(result.game.players[0].role).toBe('master');
        expect(result.game.players[1].role).toBe('guesser');
    });
});
