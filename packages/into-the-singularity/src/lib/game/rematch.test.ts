import { describe, expect, it } from 'vitest';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';
import type { Company, GameConfiguration, GameRecord, PlayerRecord } from '#lib/game/types.js';

function config(): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        maxTimeRate: 10,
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
        inflationVolatilityMultiplier: 1,
        btcPassiveAdoptionDailyK: 0.00042,
        bitcoinInitialAnnualVolatility: 0.73,
        bitcoinVolatilityAdoptionReduction: 0.9,
        negativeOutcomeBias: 1,
        wealthWeight: 0.7,
        humanityWeight: 0.3
    };
}

function company(id: string, founderId: string, name: string): Company {
    return {
        id,
        name,
        founderId,
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active'
    } as Company;
}

function completedSource(humans: number, ai = 0): GameRecord {
    const players: PlayerRecord[] = [];
    const companies = new Map<string, Company>();
    for (let i = 0; i < humans; i++) {
        const playerId = `human-${i}`;
        const companyId = `co-${i}`;
        players.push({
            playerId,
            name: `P${i}`,
            isAI: false,
            joinedAt: 1,
            slotIndex: i,
            companyId
        });
        companies.set(companyId, company(companyId, playerId, `P${i} Corp`));
    }
    for (let i = 0; i < ai; i++) {
        const slot = humans + i;
        const playerId = `ai-${i}`;
        const companyId = `ai-co-${i}`;
        players.push({
            playerId,
            name: `Bot${i}`,
            isAI: true,
            joinedAt: 1,
            slotIndex: slot,
            companyId
        });
        companies.set(companyId, { ...company(companyId, playerId, `Bot${i}`), isAI: true });
    }
    return {
        gameId: 'old',
        status: 'COMPLETED',
        players,
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'MULTIPLAYER',
        gameState: {
            config: config(),
            companies
        } as GameRecord['gameState']
    };
}

describe('createRematchRecord', () => {
    it('auto-starts single-human rematches and copies settings', () => {
        const rematch = createRematchRecord(completedSource(1, 1), 'new-solo', 100);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState?.config.startingTier).toBe('small');
        expect(rematch.players).toHaveLength(2);
        expect(rematch.rematchArrivedSlots).toBeUndefined();
        expect(rematch.pendingConfiguration).toBeUndefined();
    });

    it('keeps multi-human rematches pending with open absent seats', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings.startingTier).toBe('small');
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open', reservedFor: 'P1' })
            ])
        );
        expect(rematch.playerSetups?.get(0)?.companyName).toBe('P0 Corp');
        expect(rematch.playerSetups?.get(1)?.companyName).toBe('P1 Corp');
    });
});

describe('markRematchArrival', () => {
    it('starts when every named human has arrived', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 1000, 0);
        rematch.players.push({
            playerId: 'human-1',
            name: 'P1',
            isAI: false,
            joinedAt: 1,
            slotIndex: 1,
            companyId: 'co-1'
        });
        const slot = rematch.pendingConfiguration?.playerSlots.find(s => s.slotIndex === 1);
        if (slot) {
            slot.type = 'Set';
            slot.name = 'P1';
        }
        expect(markRematchArrival(rematch, 0, 1001).started).toBe(false);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState?.companies.size).toBe(2);
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 1000, 0);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.alreadyArrived).toBe(true);
        expect(again.started).toBe(false);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = completedSource(2);
        game.status = 'PENDING';
        game.players[1] = { ...game.players[1]!, name: '' };
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
