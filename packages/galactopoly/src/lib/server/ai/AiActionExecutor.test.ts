import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiActionExecutor } from './AiActionExecutor';
import { AiMovementReplayHandler } from './AiMovementReplayHandler';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';
import type { AiAction } from './AiDecisionMaker';

function createFakeGameStorage(gameStateJson: any) {
    const game = { gameState: gameStateJson, lastUpdateAt: Date.now() };

    return {
        getGame: vi.fn(async () => game),
        getGameStrong: vi.fn(async () => game),
        saveGame: vi.fn(async () => {}),
        saveGameStrong: vi.fn(async () => ({ lastUpdateAt: Date.now() }))
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AiActionExecutor', () => {
    let gameState: any;
    let gameStorage: any;
    const gameId = 'test-game-1';

    beforeEach(() => {
        const settings: GameSettings = {
            planetsCostMultiple: 1,
            fixedLotteryPayout: 500,
            lotteryIncludesFees: true,
            hyperwarpPassingAmount: 200
        };
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', defaultName: 'AI 1' },
            { slotIndex: 1, type: 'Set', defaultName: 'Human' }
        ];

        gameState = GalactopolyGameStateFactory.createInitialState('test-game-1', slots, settings, 'seed-1');
        gameStorage = createFakeGameStorage(gameState.toJSON());

        // Mock WebSocket notifications
        globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' } as any));
    });

    describe('persistAndNotify', () => {
        it('should save game state and notify clients', async () => {
            const originalCredits = gameState.getPlayerCredits(0);
            gameState.addCredits(0, 100);

            await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage);

            expect(gameStorage.saveGameStrong).toHaveBeenCalled();
            expect(globalThis.fetch).toHaveBeenCalled();
        });

        it('should handle WebSocket notification failures gracefully', async () => {
            globalThis.fetch = vi.fn(async () => {
                throw new Error('WebSocket error');
            });

            await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage);

            expect(gameStorage.saveGameStrong).toHaveBeenCalled();
        });

        it('should handle missing game gracefully', async () => {
            gameStorage.getGameStrong = vi.fn(async () => null);

            await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage);

            expect(gameStorage.saveGameStrong).not.toHaveBeenCalled();
        });
    });

    describe('createAndStoreMovementReplay', () => {
        it('should create and store a normal movement replay', () => {
            const playerSlot = 0;
            const rollStartPosition = 10;
            const newPosition = 15;
            const roll = { die1: 3, die2: 2, total: 5 };

            AiMovementReplayHandler.createAndStoreMovementReplay(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                newPosition,
                roll,
                false
            );

            expect(gameState.state.recentMovementReplays).toHaveLength(1);
            const replay = gameState.state.recentMovementReplays[0];
            expect(replay.playerSlotIndex).toBe(playerSlot);
            expect(replay.fromPosition).toBe(rollStartPosition);
            expect(replay.toPosition).toBe(newPosition);
            expect(replay.spaces).toBe(5);
            expect(replay.diceRoll).toEqual(roll);
            expect(replay.isDiagonal).toBe(false);
        });

        it('should create a diagonal movement replay without dice roll', () => {
            const playerSlot = 0;
            const rollStartPosition = 30;
            const newPosition = 0;
            const roll = { die1: 1, die2: 1, total: 2 };

            AiMovementReplayHandler.createAndStoreMovementReplay(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                newPosition,
                roll,
                true
            );

            expect(gameState.state.recentMovementReplays).toHaveLength(1);
            const replay = gameState.state.recentMovementReplays[0];
            expect(replay.isDiagonal).toBe(true);
            expect(replay.diceRoll).toBeUndefined();
            expect(replay.spaces).toBe(0);
        });

        it('should limit replay history to 10 entries', () => {
            for (let i = 0; i < 15; i++) {
                AiMovementReplayHandler.createAndStoreMovementReplay(
                    gameState,
                    gameId,
                    0,
                    10,
                    11,
                    { die1: 1, die2: 1, total: 2 },
                    false
                );
            }

            expect(gameState.state.recentMovementReplays).toHaveLength(10);
        });

        it('should use custom timestamp when provided', () => {
            const customTimestamp = 1234567890;
            AiMovementReplayHandler.createAndStoreMovementReplay(
                gameState,
                gameId,
                0,
                10,
                11,
                { die1: 1, die2: 1, total: 2 },
                false,
                customTimestamp
            );

            expect(gameState.state.recentMovementReplays[0].timestamp).toBe(customTimestamp);
        });
    });

    describe('createGoToPrisonMovementReplays', () => {
        it('should create two replays for go to prison scenario', () => {
            const playerSlot = 0;
            const rollStartPosition = 25;
            const goToPrisonPosition = 30;
            const roll = { die1: 5, die2: 5, total: 10 };

            AiMovementReplayHandler.createGoToPrisonMovementReplays(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                goToPrisonPosition,
                roll
            );

            expect(gameState.state.recentMovementReplays).toHaveLength(2);

            // First replay: stepwise movement to "go to prison" space
            const firstReplay = gameState.state.recentMovementReplays[0];
            expect(firstReplay.fromPosition).toBe(rollStartPosition);
            expect(firstReplay.toPosition).toBe(goToPrisonPosition);
            expect(firstReplay.isDiagonal).toBe(false);
            expect(firstReplay.diceRoll).toEqual(roll);

            // Second replay: diagonal movement to prison
            const secondReplay = gameState.state.recentMovementReplays[1];
            expect(secondReplay.fromPosition).toBe(goToPrisonPosition);
            expect(secondReplay.toPosition).toBe(0);
            expect(secondReplay.isDiagonal).toBe(true);
            expect(secondReplay.diceRoll).toBeUndefined();
            expect(secondReplay.timestamp).toBeGreaterThan(firstReplay.timestamp);
        });
    });

    describe('handleGoToPrisonSpace', () => {
        it('should put player in jail and set position to prison', () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];

            const result = AiActionExecutor.handleGoToPrisonSpace(
                gameState,
                playerSlot,
                playerName,
                actions
            );

            expect(gameState.isPlayerInJail(playerSlot)).toBe(true);
            expect(gameState.getPlayerPosition(playerSlot)).toBe(0);
            expect(gameState.state.doublesCount).toBe(0);
            expect(result.newPosition).toBe(0);
            expect(result.isDiagonal).toBe(true);
            expect(actions).toHaveLength(1);
            expect(actions[0].message).toContain('Go to Interstellar Prison');
        });
    });

    describe('handleNormalLanding', () => {
        it('should process landing and execute decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const newPosition = 1; // First property
            const rollTotal = 1;
            const passedHyperwarp = false;
            const actions: AiAction[] = [];

            // Mock LandingHandler to return a buy-property action
            vi.spyOn(LandingHandler, 'handleLanding').mockReturnValue({
                type: 'buy-property',
                propertyId: 1,
                propertyName: 'Test Property',
                propertyPrice: 100
            } as any);

            // Mock AiDecisionMaker to return a buy decision
            const { AiDecisionMaker } = await import('./AiDecisionMaker');
            vi.spyOn(AiDecisionMaker, 'makeDecision').mockReturnValue({
                type: 'buy-property',
                propertyId: 1,
                propertyName: 'Test Property',
                message: 'AI buys property'
            });

            // Mock PropertyManager
            vi.spyOn(PropertyManager, 'buyProperty').mockReturnValue({
                success: true
            } as any);

            await AiActionExecutor.handleNormalLanding(
                gameState,
                playerSlot,
                playerName,
                newPosition,
                rollTotal,
                passedHyperwarp,
                actions
            );

            expect(LandingHandler.handleLanding).toHaveBeenCalled();
            expect(AiDecisionMaker.makeDecision).toHaveBeenCalled();
            expect(PropertyManager.buyProperty).toHaveBeenCalled();
        });
    });

    describe('executeDecision', () => {
        it('should execute buy-property decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'buy-property',
                propertyId: 1,
                propertyName: 'Test Property',
                message: 'Buying property'
            };

            vi.spyOn(PropertyManager, 'buyProperty').mockReturnValue({
                success: true
            } as any);

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(PropertyManager.buyProperty).toHaveBeenCalledWith(gameState, playerSlot, 1);
            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('buy-property');
        });

        it('should handle failed buy-property decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'buy-property',
                propertyId: 1,
                propertyName: 'Test Property'
            };

            vi.spyOn(PropertyManager, 'buyProperty').mockReturnValue({
                success: false,
                error: 'Insufficient credits'
            } as any);
            vi.spyOn(AuctionManager, 'startAuction').mockReturnValue({ success: false } as any);

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions.length).toBeGreaterThanOrEqual(1);
            expect(actions[0].type).toBe('decline-property');
            expect(actions[0].message).toContain('cannot buy');
        });

        it('should execute pay-rent decision when player can afford', async () => {
            const playerSlot = 0;
            const ownerSlot = 1;
            const playerName = 'AI 1';
            const startingCredits = gameState.getPlayerCredits(playerSlot);
            gameState.addCredits(playerSlot, 1000);
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'pay-rent',
                propertyId: 1,
                propertyName: 'Test Property',
                rent: 50,
                ownerSlot
            };

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('pay-rent');
            expect(gameState.getPlayerCredits(playerSlot)).toBe(startingCredits + 1000 - 50);
            expect(gameState.getPlayerCredits(ownerSlot)).toBeGreaterThan(1500); // Starting + rent
        });

        it('should handle pay-rent when player cannot afford', async () => {
            const playerSlot = 0;
            const ownerSlot = 1;
            const playerName = 'AI 1';
            gameState.subtractCredits(playerSlot, gameState.getPlayerCredits(playerSlot) - 10); // Leave only 10 credits
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'pay-rent',
                propertyId: 1,
                propertyName: 'Test Property',
                rent: 50,
                ownerSlot
            };

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('bankrupt');
            expect(actions[0].message).toContain('bankrupt');
        });

        it('should execute draw-card decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'draw-card',
                cardType: 'random-events'
            };

            const mockCard = {
                title: 'Test Card',
                description: 'Test description',
                type: 'move'
            };

            vi.spyOn(CardManager, 'drawCard').mockReturnValue(mockCard as any);
            vi.spyOn(CardManager, 'executeCardAction').mockReturnValue({
                success: true
            } as any);

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(CardManager.drawCard).toHaveBeenCalled();
            expect(CardManager.executeCardAction).toHaveBeenCalled();
            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('draw-card');
        });

        it('should execute pay-tax decision for wealth tax', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.addCredits(playerSlot, 1000);
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'pay-tax',
                taxType: 'wealth-tax'
            };

            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: true,
                amount: 200
            } as any);

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(TaxManager.payWealthTax).toHaveBeenCalled();
            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('pay-tax');
            expect(actions[0].taxAmount).toBe(200);
        });

        it('should execute pay-tax decision for luxury tax', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.addCredits(playerSlot, 1000);
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'pay-tax',
                taxType: 'luxury-tax'
            };

            vi.spyOn(TaxManager, 'payLuxuryTax').mockReturnValue({
                success: true,
                amount: 100
            } as any);

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(TaxManager.payLuxuryTax).toHaveBeenCalled();
            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('pay-tax');
            expect(actions[0].taxAmount).toBe(100);
        });

        it('should handle decline-property decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'decline-property',
                propertyId: 1,
                propertyName: 'Test Property',
                message: 'Declining property'
            };

            vi.spyOn(AuctionManager, 'startAuction').mockReturnValue({ success: false } as any);

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions.length).toBeGreaterThanOrEqual(1);
            expect(actions[0].type).toBe('decline-property');
        });

        it('should handle none type decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'none'
            };

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions).toHaveLength(0);
        });

        it('should execute build-colony decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'build-colony',
                propertyId: 1,
                propertyName: 'Test Property',
                message: 'Builds colony',
                cost: 50
            };

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('build-colony');
            expect(actions[0].propertyId).toBe(1);
        });

        it('should execute build-city decision', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'build-city',
                propertyId: 1,
                propertyName: 'Test Property',
                message: 'Builds city',
                cost: 200
            };

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('build-city');
        });

        it('should handle pay-tax when tax payment fails', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.subtractCredits(playerSlot, gameState.getPlayerCredits(playerSlot) - 10);
            const actions: AiAction[] = [];
            const decision: AiAction = {
                type: 'pay-tax',
                taxType: 'wealth-tax'
            };

            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: false,
                error: 'Insufficient credits',
                amount: 0
            } as any);

            await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);

            expect(actions).toHaveLength(1);
            expect(actions[0].type).toBe('pay-tax');
            expect(actions[0].message).toContain('cannot pay tax');
        });
    });

    describe('liquidateAssets', () => {
        it('returns 0 when player has no assets to liquidate', () => {
            const playerSlot = 0;
            const actions: AiAction[] = [];
            gameState.subtractCredits(playerSlot, gameState.getPlayerCredits(playerSlot) - 50);

            const result = AiActionExecutor.liquidateAssets(
                gameState,
                playerSlot,
                100,
                actions,
                'AI 1'
            );

            expect(typeof result).toBe('number');
            expect(result).toBe(0);
        });

        it('returns number when target already met', () => {
            const playerSlot = 0;
            gameState.addCredits(playerSlot, 5000);
            const actions: AiAction[] = [];

            const result = AiActionExecutor.liquidateAssets(
                gameState,
                playerSlot,
                0,
                actions,
                'AI 1'
            );

            expect(typeof result).toBe('number');
            expect(result).toBe(0);
            expect(actions).toHaveLength(0);
        });
    });
});

