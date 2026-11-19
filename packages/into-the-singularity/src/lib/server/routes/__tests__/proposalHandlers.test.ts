import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyProposalMutation } from '#lib/server/game/room/activeGameMutations/applyProposal.js';
import type { Company, Proposal } from '#lib/game/types.js';
import type { MutationLoopContext } from '#lib/server/game/room/activeGameMutations/types.js';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import type { GameConfiguration, GameRecord, PlayerSetup } from '#lib/game/types.js';

const persistMock = vi.hoisted(() => ({
    persistMutationWithAction: vi.fn()
}));

vi.mock('#lib/server/game/room/activeGameMutations/persistAndBroadcast.js', () => ({
    persistMutationWithAction: persistMock.persistMutationWithAction
}));

function company(id: string, founderId: string): Company {
    return {
        id,
        founderId,
        name: id,
        status: 'active',
        cash: 1_000_000,
        valuation: 1_000_000,
        sharePrice: 10,
        sharesOutstanding: 100_000,
        totalDebt: 0,
        netWorth: 1_000_000,
        timeVote: 1,
        portfolio: {} as Company['portfolio'],
        weeklyBudget: {} as Company['weeklyBudget'],
        techState: {} as Company['techState'],
        humanEmployees: 0,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 0, averageSalary: 0 }
    } as Company;
}

function minimalConfig(): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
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
        wealthWeight: 0.7,
        humanityWeight: 0.3
    } as GameConfiguration;
}

function minimalSetup(): PlayerSetup {
    return {
        companyName: 'Co',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'small'
    };
}

function mutationContext(): MutationLoopContext {
    const gameRecord: GameRecord = {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [
            { playerId: 'p1', name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0, companyId: 'c1' },
            { playerId: 'p2', name: 'P2', isAI: false, joinedAt: 0, slotIndex: 1, companyId: 'c2' }
        ],
        gameState: null,
        createdAt: 0,
        lastUpdateAt: 0
    };
    const state = createInitialGameState(minimalConfig(), minimalSetup(), 'p1');
    state.companies = new Map([
        ['c1', company('c1', 'p1')],
        ['c2', company('c2', 'p2')]
    ]);
    gameRecord.gameState = state;
    return {
        gameRecord,
        state,
        broadcastState: null,
        lastSaveAt: 0,
        accumulatedDays: 0
    };
}

const storage = { saveGame: vi.fn() } as unknown as import('#lib/server/storage/GameStorage.js').GameStorage;

describe('applyProposalMutation', () => {
    beforeEach(() => {
        persistMock.persistMutationWithAction.mockReset();
        persistMock.persistMutationWithAction.mockResolvedValue(undefined);
    });

    it('returns 400 when create body is missing proposal', async () => {
        const loop = mutationContext();
        const result = await applyProposalMutation(loop, storage, undefined, {
            action: 'create',
            playerId: 'p1'
        });
        expect(result).toEqual({ ok: false, status: 400, body: { error: 'Proposal data required' } });
        expect(persistMock.persistMutationWithAction).not.toHaveBeenCalled();
    });

    it('returns 403 when responder company is not the recipient', async () => {
        const loop = mutationContext();
        const proposal: Proposal = {
            id: 'pr1',
            fromCompanyId: 'c1',
            toCompanyId: 'c2',
            type: 'trade',
            terms: { offering: [], requesting: [{ type: 'cash', amount: 1 }] },
            status: 'pending',
            createdAt: new Date(),
            expiresAt: new Date()
        };
        loop.state.proposals.set('pr1', proposal);

        const result = await applyProposalMutation(loop, storage, undefined, {
            action: 'respond',
            playerId: 'p1',
            response: { proposalId: 'pr1', response: 'accept' }
        });

        expect(result).toEqual({
            ok: false,
            status: 403,
            body: { error: 'Not authorized to respond to this proposal' }
        });
        expect(persistMock.persistMutationWithAction).not.toHaveBeenCalled();
    });

    it('returns 400 when respond body is missing response', async () => {
        const loop = mutationContext();
        const result = await applyProposalMutation(loop, storage, undefined, {
            action: 'respond',
            playerId: 'p2'
        });
        expect(result).toEqual({ ok: false, status: 400, body: { error: 'Response data required' } });
        expect(persistMock.persistMutationWithAction).not.toHaveBeenCalled();
    });
});
