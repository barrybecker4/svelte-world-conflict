import { describe, it, expect } from 'vitest';
import { executeAction } from '../actionHandlers';
import type { GameRecord } from '#lib/game/types.js';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import type { GameConfiguration, PlayerSetup } from '#lib/game/types.js';
import type { PendingPolicyQuestion } from '#lib/game/types/policy.js';

function minimalConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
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
        humanityWeight: 0.3,
        ...overrides
    } as GameConfiguration;
}

function minimalSetup(overrides: Partial<PlayerSetup> = {}): PlayerSetup {
    return {
        companyName: 'Test Co',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'small',
        ...overrides
    };
}

function gameWithPlayer(playerId: string): GameRecord {
    const config = minimalConfig();
    const setup = minimalSetup();
    const gameState = createInitialGameState(config, setup, playerId);
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [{ playerId, name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0 }],
        gameState,
        createdAt: 0,
        lastUpdateAt: 0
    };
}

function getFirstCompany(game: GameRecord) {
    return Array.from(game.gameState!.companies.values())[0];
}

function makePendingPolicyQuestion(id: string): PendingPolicyQuestion {
    return {
        question: {
            id,
            milestoneId: 'agi',
            questionText: 'Test policy',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: [],
            consequenceYes: 'yes',
            consequenceNo: 'no'
        },
        votes: new Map(),
        deadline: new Date(Date.now() + 60_000),
        voteDeadlineAt: Date.now() + 60_000,
        resolved: false
    };
}

describe('executeAction', () => {
    const playerId = 'player-1';

    it('returns error when game state is missing', () => {
        const game = gameWithPlayer(playerId);
        game.gameState = null;
        expect(executeAction({ game, playerId, action: 'budget_update', data: {} })).toEqual({
            ok: false,
            status: 404,
            message: 'Game not found'
        });
    });

    it('returns error when company not found for player', () => {
        const game = gameWithPlayer(playerId);
        const otherId = 'player-2';
        expect(executeAction({ game, playerId: otherId, action: 'budget_update', data: {} })).toEqual({
            ok: false,
            status: 404,
            message: 'Company not found'
        });
    });

    it('returns error for invalid action', () => {
        const game = gameWithPlayer(playerId);
        expect(executeAction({ game, playerId, action: 'invalid_action' as any, data: {} })).toEqual({
            ok: false,
            status: 400,
            message: 'Invalid action'
        });
    });

    it('succeeds for budget_update with valid data', () => {
        const game = gameWithPlayer(playerId);
        const budget = {
            rdPercent: 10,
            marketingPercent: 20,
            engineeringPercent: 30,
            manufacturingPercent: 30,
            aiPayrollPercent: 50,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: []
        };
        expect(executeAction({ game, playerId, action: 'budget_update', data: budget })).toEqual({ ok: true });
        const wb = game.gameState!.companies.get(Array.from(game.gameState!.companies.keys())[0])!.weeklyBudget;
        expect(wb.rdPercent).toBe(10);
        expect(wb.aiPayrollPercent).toBe(50);
    });

    it('returns error for budget_update when main buckets exceed 100%', () => {
        const game = gameWithPlayer(playerId);
        const budget = {
            rdPercent: 50,
            marketingPercent: 50,
            engineeringPercent: 50,
            manufacturingPercent: 50,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: []
        };
        const result = executeAction({ game, playerId, action: 'budget_update', data: budget });
        expect(result).toEqual({ ok: false, status: 400, message: expect.stringContaining('Invalid') });
    });

    it('succeeds for investment_order with valid market buy payload', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        const before = company.weeklyBudget.investmentOrders.length;
        const order = {
            type: 'market' as const,
            side: 'buy' as const,
            amount: 1000,
            asset: 'gold' as const
        };
        expect(executeAction({ game, playerId, action: 'investment_order', data: order })).toEqual({ ok: true });
        expect(company.weeklyBudget.investmentOrders.length).toBe(before + 1);
        expect(company.weeklyBudget.investmentOrders.at(-1)).toMatchObject({
            type: 'market',
            side: 'buy',
            amount: 1000
        });
    });

    it('returns error for investment_order with invalid type', () => {
        const game = gameWithPlayer(playerId);
        expect(
            executeAction({
                game,
                playerId,
                action: 'investment_order',
                data: { type: 'stop', side: 'buy', amount: 1, asset: 'gold' }
            })
        ).toEqual({ ok: false, status: 400, message: expect.stringContaining('Invalid investment order') });
    });

    it('returns error for investment_order when payload is not an object', () => {
        const game = gameWithPlayer(playerId);
        expect(executeAction({ game, playerId, action: 'investment_order', data: null })).toEqual({
            ok: false,
            status: 400,
            message: expect.stringContaining('Invalid investment order')
        });
    });

    it('succeeds for time_vote with valid rate', () => {
        const game = gameWithPlayer(playerId);
        expect(executeAction({ game, playerId, action: 'time_vote', data: { rate: 5 } })).toEqual({ ok: true });
    });

    it('returns error for time_vote out of range', () => {
        const game = gameWithPlayer(playerId);
        expect(executeAction({ game, playerId, action: 'time_vote', data: { rate: 11 } })).toEqual({
            ok: false,
            status: 403,
            message: 'Time vote must be between 0 and 10'
        });
    });

    it('succeeds for declare_bankruptcy and marks company bankrupt with 0 employees', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        expect(company.status).toBe('active');
        expect(executeAction({ game, playerId, action: 'declare_bankruptcy', data: {} })).toEqual({ ok: true });
        expect(company.status).toBe('bankrupt');
        expect(company.humanEmployees).toBe(0);
        expect(company.aiEmployees).toEqual({
            assistants: 0,
            workers: 0,
            managers: 0,
            executives: 0
        });
        expect(company.humanWorkforce.count).toBe(0);
    });

    it('returns error for asset_trade with invalid asset', () => {
        const game = gameWithPlayer(playerId);
        expect(
            executeAction({
                game,
                playerId,
                action: 'asset_trade',
                data: { side: 'buy', asset: 'not_real_asset', amount: 100 }
            })
        ).toEqual({ ok: false, status: 400, message: 'Invalid asset' });
    });

    it('succeeds for asset_trade buy and returns executed payload', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.cash = 1_000_000;
        const result = executeAction({
            game,
            playerId,
            action: 'asset_trade',
            data: { side: 'buy', asset: 'gold', amount: 10_000 }
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.assetTrade?.quantity).toBeGreaterThan(0);
        }
    });

    it('sets recurringAssetBuys when asset_trade buy succeeds with recurring true', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.cash = 1_000_000;
        expect(
            executeAction({
                game,
                playerId,
                action: 'asset_trade',
                data: { side: 'buy', asset: 'gold', amount: 10_000, recurring: true }
            })
        ).toMatchObject({ ok: true });
        expect(company.recurringAssetBuys).toEqual([{ asset: 'gold', amount: 10_000 }]);
    });

    it('updates same asset entry when recurring buy repeats for that asset', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.cash = 2_000_000;
        company.recurringAssetBuys = [{ asset: 'gold', amount: 5_000 }];
        expect(
            executeAction({
                game,
                playerId,
                action: 'asset_trade',
                data: { side: 'buy', asset: 'gold', amount: 12_000, recurring: true }
            })
        ).toMatchObject({ ok: true });
        expect(company.recurringAssetBuys).toEqual([{ asset: 'gold', amount: 12_000 }]);
    });

    it('adds second asset to recurringAssetBuys', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.cash = 2_000_000;
        company.recurringAssetBuys = [{ asset: 'gold', amount: 5_000 }];
        expect(
            executeAction({
                game,
                playerId,
                action: 'asset_trade',
                data: { side: 'buy', asset: 'stock_index', amount: 8_000, recurring: true }
            })
        ).toMatchObject({ ok: true });
        expect(company.recurringAssetBuys).toEqual([
            { asset: 'gold', amount: 5_000 },
            { asset: 'stock_index', amount: 8_000 }
        ]);
    });

    it('does not set recurringAssetBuys for AI company', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.isAI = true;
        company.cash = 1_000_000;
        expect(
            executeAction({
                game,
                playerId,
                action: 'asset_trade',
                data: { side: 'buy', asset: 'gold', amount: 10_000, recurring: true }
            })
        ).toMatchObject({ ok: true });
        expect(company.recurringAssetBuys).toBeUndefined();
    });

    it('recurring_asset_buy_cancel clears all when data has no asset', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.recurringAssetBuys = [
            { asset: 'gold', amount: 5_000 },
            { asset: 'stock_index', amount: 3_000 }
        ];
        expect(executeAction({ game, playerId, action: 'recurring_asset_buy_cancel', data: {} })).toEqual({ ok: true });
        expect(company.recurringAssetBuys).toBeUndefined();
    });

    it('recurring_asset_buy_cancel removes one asset when data.asset is set', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.recurringAssetBuys = [
            { asset: 'gold', amount: 5_000 },
            { asset: 'stock_index', amount: 3_000 }
        ];
        expect(
            executeAction({
                game,
                playerId,
                action: 'recurring_asset_buy_cancel',
                data: { asset: 'gold' }
            })
        ).toEqual({ ok: true });
        expect(company.recurringAssetBuys).toEqual([{ asset: 'stock_index', amount: 3_000 }]);
    });

    it('returns error for stock_buyback when company has insufficient cash', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        company.cash = 0;
        expect(executeAction({ game, playerId, action: 'stock_buyback', data: { amount: 100 } })).toEqual({
            ok: false,
            status: 403,
            message: 'Insufficient cash for buyback'
        });
    });

    it('returns error for policy_vote when player is AI', () => {
        const game = gameWithPlayer(playerId);
        game.players[0].isAI = true;
        const result = executeAction({
            game,
            playerId,
            action: 'policy_vote',
            data: { questionId: 'q1', vote: 'yes', lobbyDollars: 1 }
        });
        expect(result).toEqual({
            ok: false,
            status: 403,
            message: 'Only human players may vote on policy decisions'
        });
    });

    it('policy_vote resolves immediately in single-human game', () => {
        const game = gameWithPlayer(playerId);
        game.gameState!.macro.pendingPolicyQuestions = [makePendingPolicyQuestion('policy-1')];
        const result = executeAction({
            game,
            playerId,
            action: 'policy_vote',
            data: { questionId: 'policy-1', vote: 'yes', lobbyDollars: 0 }
        });
        expect(result).toEqual({ ok: true });
        expect(game.gameState!.macro.pendingPolicyQuestions).toHaveLength(0);
        expect(game.gameState!.macro.policyDecisions.has('policy-1')).toBe(true);
    });

    it('policy_vote resolves after both humans vote in a two-player game', () => {
        const game = gameWithPlayer(playerId);
        const player2Id = 'player-2';
        const company2 = {
            ...getFirstCompany(game),
            id: 'company-2',
            founderId: player2Id,
            name: 'Co 2'
        };
        game.gameState!.companies.set('company-2', company2);
        game.players.push({
            playerId: player2Id,
            name: 'P2',
            isAI: false,
            joinedAt: 0,
            slotIndex: 1
        });
        game.gameState!.macro.pendingPolicyQuestions = [makePendingPolicyQuestion('wealth_taxes')];

        const first = executeAction({
            game,
            playerId,
            action: 'policy_vote',
            data: { questionId: 'wealth_taxes', vote: 'yes', lobbyDollars: 0 }
        });
        expect(first).toEqual({ ok: true });
        expect(game.gameState!.macro.pendingPolicyQuestions).toHaveLength(1);
        expect(game.gameState!.macro.pendingPolicyQuestions[0].votes.has(playerId)).toBe(true);

        const second = executeAction({
            game,
            playerId: player2Id,
            action: 'policy_vote',
            data: { questionId: 'wealth_taxes', vote: 'no', lobbyDollars: 0 }
        });
        expect(second).toEqual({ ok: true });
        expect(game.gameState!.macro.pendingPolicyQuestions).toHaveLength(0);
        expect(game.gameState!.macro.policyDecisions.has('wealth_taxes')).toBe(true);
    });

    it('returns error for policy_vote when lobbyDollars is NaN and does not change cash', () => {
        const game = gameWithPlayer(playerId);
        const company = getFirstCompany(game);
        const cashBefore = company.cash;
        game.gameState!.macro.pendingPolicyQuestions = [makePendingPolicyQuestion('policy-nan')];
        const result = executeAction({
            game,
            playerId,
            action: 'policy_vote',
            data: { questionId: 'policy-nan', vote: 'yes', lobbyDollars: Number.NaN }
        });
        expect(result).toEqual({
            ok: false,
            status: 403,
            message: 'Lobby dollars must be a finite number'
        });
        expect(company.cash).toBe(cashBefore);
    });

    it('returns error for policy_vote when lobbyDollars is Infinity', () => {
        const game = gameWithPlayer(playerId);
        game.gameState!.macro.pendingPolicyQuestions = [makePendingPolicyQuestion('policy-inf')];
        const result = executeAction({
            game,
            playerId,
            action: 'policy_vote',
            data: { questionId: 'policy-inf', vote: 'yes', lobbyDollars: Number.POSITIVE_INFINITY }
        });
        expect(result).toEqual({
            ok: false,
            status: 403,
            message: 'Lobby dollars must be a finite number'
        });
    });

    it('boot_vote majority clears away player and bankrupts away company', () => {
        const game = gameWithPlayer(playerId);
        const firstCompany = getFirstCompany(game);
        const secondPlayerId = 'player-2';
        const secondCompany = structuredClone(firstCompany);
        secondCompany.id = 'company-2';
        secondCompany.name = 'Second Co';
        secondCompany.founderId = secondPlayerId;
        secondCompany.status = 'active';
        game.gameState!.companies.set(secondCompany.id, secondCompany);
        game.players.push({ playerId: secondPlayerId, name: 'P2', isAI: false, joinedAt: 0, slotIndex: 1 });
        game.gameState!.macro.awayPlayerId = playerId;
        game.gameState!.macro.awayPlayerName = 'P1';

        const result = executeAction({ game, playerId: secondPlayerId, action: 'boot_vote', data: {} });
        expect(result).toEqual({ ok: true });
        expect(game.gameState!.macro.awayPlayerId).toBeNull();
        expect(firstCompany.status).toBe('bankrupt');
    });
});
