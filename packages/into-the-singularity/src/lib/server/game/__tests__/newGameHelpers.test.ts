import { describe, it, expect } from 'vitest';
import {
    createGameRecord,
    createPlayersFromSlots,
    createGameStateIfActive
} from '../newGameHelpers';
import type { GameConfiguration, PlayerRecord, PlayerSetup, PlayerSlot } from '$lib/game/types';

const minimalConfig: GameConfiguration = {
    maxPlayers: 4,
    aiPlayerCount: 1,
    baseTimeRate: 1,
    endCondition: { type: 'endYear', year: 2035 },
    startDate: new Date('2030-01-01'),
    aiDifficulty: 'medium',
    startingTier: 'small',
    startingCapitalRange: [0, 0],
    startingEmployeeRange: [0, 0],
    initialAssetPrices: {
        stockIndex: 100,
        bondIndex: 100,
        goldPerOz: 2000,
        bitcoinPrice: 50000,
        realEstateIndex: 100
    },
    blackSwanMultiplier: 1,
    wealthWeight: 0.7,
    humanityWeight: 0.3
} as GameConfiguration;

const minimalSetup: PlayerSetup = {
    companyName: 'Test Co',
    industry: 'ai_ml',
    location: 'san_francisco',
    startingTier: 'small'
};

describe('createPlayersFromSlots', () => {
    it('creates one human player for Set slot with creator id', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'Creator' }
        ];
        const players = createPlayersFromSlots(slots, 'Creator', 'creator-123');
        expect(players).toHaveLength(1);
        expect(players[0].playerId).toBe('creator-123');
        expect(players[0].isAI).toBe(false);
        expect(players[0].name).toBe('Creator');
    });

    it('creates AI player for AI slot', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', name: 'Bot 1' }
        ];
        const players = createPlayersFromSlots(slots, 'Human', 'human-1');
        expect(players).toHaveLength(1);
        expect(players[0].isAI).toBe(true);
        expect(players[0].name).toBe('Bot 1');
        expect(players[0].playerId).not.toBe('human-1');
        expect(players[0].playerId.startsWith('player-')).toBe(true);
    });

    it('ignores Open slots', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'P1' },
            { slotIndex: 1, type: 'Open' }
        ];
        const players = createPlayersFromSlots(slots, 'P1', 'p1-id');
        expect(players).toHaveLength(1);
    });
});

describe('createGameStateIfActive', () => {
    it('returns null for PENDING status', () => {
        const result = createGameStateIfActive(
            'PENDING',
            minimalConfig,
            [],
            [],
            new Map(),
            minimalSetup,
            'p1'
        );
        expect(result).toBeNull();
    });
});

describe('createGameRecord', () => {
    it('includes pendingConfiguration for PENDING status', () => {
        const players: PlayerRecord[] = [
            { playerId: 'p1', name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0 }
        ];
        const slots: PlayerSlot[] = [{ slotIndex: 0, type: 'Set', name: 'P1' }];
        const playerSetups = new Map<number, PlayerSetup>([[0, minimalSetup]]);

        const record = createGameRecord(
            'its-x',
            'PENDING',
            players,
            null,
            slots,
            minimalConfig,
            'MULTIPLAYER',
            playerSetups
        );

        expect(record.status).toBe('PENDING');
        expect(record.pendingConfiguration).toBeDefined();
        expect(record.pendingConfiguration?.playerSlots).toEqual(slots);
        expect(record.playerSetups).toBeDefined();
    });

    it('omits pendingConfiguration for ACTIVE status', () => {
        const players: PlayerRecord[] = [
            { playerId: 'p1', name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0 }
        ];
        const slots: PlayerSlot[] = [{ slotIndex: 0, type: 'Set', name: 'P1' }];
        const playerSetups = new Map<number, PlayerSetup>([[0, minimalSetup]]);

        const record = createGameRecord(
            'its-x',
            'ACTIVE',
            players,
            null,
            slots,
            minimalConfig,
            'AI',
            playerSetups
        );

        expect(record.status).toBe('ACTIVE');
        expect(record.pendingConfiguration).toBeUndefined();
        expect(record.playerSetups).toBeUndefined();
    });
});
