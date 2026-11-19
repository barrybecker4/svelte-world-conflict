import { describe, expect, it } from 'vitest';
import {
    createGameRecord,
    createDefaultSlots,
    determineGameAttributes,
    normalizeGameSettings
} from './gameCreation';
import { ApiError, createPlayer } from './api-utils';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player, PlayerSlot } from '#lib/game/entities/gameTypes.js';

describe('normalizeGameSettings', () => {
    it('applies defaults', () => {
        const settings = normalizeGameSettings({});
        expect(settings.fogOfWar).toBe(true);
        expect(settings.gameSpeed).toBe(WARFRONT_CONSTANTS.CONFIG.GAME_SPEED.default);
        expect(settings.unitCap).toBe(WARFRONT_CONSTANTS.CONFIG.UNIT_CAP.default);
        expect(settings.scorchedEarthFade).toBe(WARFRONT_CONSTANTS.CONFIG.SCORCHED_EARTH_FADE.default);
        expect(settings.matchMode).toBe('ffa');
    });

    it('clamps gameSpeed and unitCap', () => {
        const settings = normalizeGameSettings({ gameSpeed: 99, unitCap: 1 });
        expect(settings.gameSpeed).toBe(WARFRONT_CONSTANTS.CONFIG.GAME_SPEED.max);
        expect(settings.unitCap).toBe(WARFRONT_CONSTANTS.CONFIG.UNIT_CAP.min);
    });

    it('accepts scorched earth fade options', () => {
        expect(normalizeGameSettings({ scorchedEarthFade: '1m' }).scorchedEarthFade).toBe('1m');
        expect(normalizeGameSettings({ scorchedEarthFade: '5m' }).scorchedEarthFade).toBe('5m');
        expect(normalizeGameSettings({ scorchedEarthFade: 'never' }).scorchedEarthFade).toBe('never');
    });

    it('rejects unknown arena', () => {
        expect(() => normalizeGameSettings({ arenaId: 'nope' as never })).toThrow(ApiError);
    });

    it('rejects unknown scorched earth fade', () => {
        expect(() => normalizeGameSettings({ scorchedEarthFade: '2m' as never })).toThrow(ApiError);
    });
});

describe('determineGameAttributes', () => {
    it('creates a pending lobby when slots are empty', () => {
        const players: Player[] = [];
        const result = determineGameAttributes('MULTIPLAYER', [], 'Alpha', players);
        expect(result).toEqual({ gameStatus: 'PENDING', finalGameType: 'MULTIPLAYER' });
        expect(players).toHaveLength(1);
        expect(players[0]!.slotIndex).toBe(0);
    });

    it('places creator on first Open slot when no Set slot exists', () => {
        const players: Player[] = [];
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', name: 'Bot', difficulty: 'easy' },
            { slotIndex: 1, type: 'Open' }
        ];
        const result = determineGameAttributes('MULTIPLAYER', slots, 'Creator', players);
        expect(result.gameStatus).toBe('PENDING');
        expect(players).toHaveLength(1);
        expect(players[0]!).toMatchObject({ name: 'Creator', slotIndex: 1, isAI: false });
    });

    it('rejects too many active slots', () => {
        const players: Player[] = [];
        const slots: PlayerSlot[] = Array.from({ length: WARFRONT_CONSTANTS.MAX_PLAYERS + 1 }, (_, i) => ({
            slotIndex: i,
            type: 'Open' as const
        }));
        expect(() => determineGameAttributes('MULTIPLAYER', slots, 'Creator', players)).toThrow(
            /At most/
        );
    });

    it('instant-starts when no open slots', () => {
        const players: Player[] = [];
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'Host' },
            { slotIndex: 1, type: 'AI', name: 'Bot', difficulty: 'medium' }
        ];
        const result = determineGameAttributes('MULTIPLAYER', slots, 'Host', players);
        expect(result).toEqual({ gameStatus: 'ACTIVE', finalGameType: 'AI' });
        expect(players).toHaveLength(2);
        expect(players.map(p => p.slotIndex).sort()).toEqual([0, 1]);
    });
});

describe('createGameRecord', () => {
    it('builds a pending lobby for the creator', () => {
        const record = createGameRecord({ playerName: 'Alpha' });
        expect(record.status).toBe('PENDING');
        expect(record.players).toHaveLength(1);
        expect(record.pendingConfiguration?.playerSlots).toEqual([
            expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'Alpha' })
        ]);
    });

    it('rejects duplicate names', () => {
        expect(() =>
            createGameRecord({
                playerName: 'Same',
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Same' },
                    { slotIndex: 1, type: 'Set', name: 'Same' }
                ]
            })
        ).toThrow(/Duplicate player name/);
    });

    it('rejects teams mode with a single team', () => {
        expect(() =>
            createGameRecord({
                playerName: 'Host',
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host', teamId: 0 },
                    { slotIndex: 1, type: 'AI', name: 'Bot', teamId: 0, difficulty: 'weak' }
                ],
                settings: { matchMode: 'teams' }
            })
        ).toThrow(/two teams/i);
    });

    it('assigns shared teamIds in teams mode', () => {
        const record = createGameRecord({
            playerName: 'Host',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host', teamId: 0 },
                { slotIndex: 1, type: 'AI', name: 'Ally', teamId: 0, difficulty: 'weak' },
                { slotIndex: 2, type: 'AI', name: 'Foe', teamId: 1, difficulty: 'weak' },
                { slotIndex: 3, type: 'AI', name: 'Foe2', teamId: 1, difficulty: 'weak' }
            ],
            settings: { matchMode: 'teams', arenaId: 'cinderfields' }
        });
        expect(record.status).toBe('ACTIVE');
        expect(record.playMode).toBe('local');
        expect(record.gameState?.gameplaySettings.matchMode).toBe('teams');
        expect(record.players.map(p => p.teamId)).toEqual([0, 0, 1, 1]);
    });

    it('carries lobby spawnIndex onto players for match start', () => {
        const record = createGameRecord({
            playerName: 'Host',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host', spawnIndex: 2 },
                { slotIndex: 1, type: 'AI', name: 'Bot', difficulty: 'weak', spawnIndex: 0 }
            ],
            settings: { arenaId: 'dustbowl' }
        });
        expect(record.status).toBe('ACTIVE');
        expect(record.players.map(p => p.spawnIndex)).toEqual([2, 0]);
        const hqs = Object.values(record.gameState!.structures).filter(s => s.type === 'hq');
        const hostHq = hqs.find(h => h.owner === 0)!;
        const botHq = hqs.find(h => h.owner === 1)!;
        const pads = record.gameState!.arena.spawns;
        expect(hostHq.x).toBeCloseTo(pads[2]!.x, 5);
        expect(botHq.x).toBeCloseTo(pads[0]!.x, 5);
    });
});

describe('createDefaultSlots', () => {
    it('maps players and pads open slots to MIN_PLAYERS', () => {
        const players = [createPlayer('A', 0, false)];
        const slots = createDefaultSlots(players, true);
        expect(slots[0]).toMatchObject({ slotIndex: 0, type: 'Set', name: 'A' });
        if (WARFRONT_CONSTANTS.MIN_PLAYERS > 1) {
            expect(slots.some(s => s.type === 'Open')).toBe(true);
        }
    });
});
