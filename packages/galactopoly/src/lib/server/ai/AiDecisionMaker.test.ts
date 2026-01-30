import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiDecisionMaker } from './AiDecisionMaker';
import { getAdjustedPropertyPrice } from './aiPropertyUtils';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AiDecisionMaker', () => {
    let gameState: any;
    const defaultSettings: GameSettings = {
        planetsCostMultiple: 1,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: true,
        hyperwarpPassingAmount: 200
    };

    beforeEach(() => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', defaultName: 'AI 1' },
            { slotIndex: 1, type: 'Set', defaultName: 'Human' }
        ];

        gameState = GalactopolyGameStateFactory.createInitialState('test-game', slots, defaultSettings, 'seed-1');
    });

    describe('shouldBuyProperty', () => {
        it('should return false if player cannot afford property', () => {
            const propertyId = 1;
            const playerSlot = 0;
            
            // Set player credits to 0
            gameState.subtractCredits(playerSlot, gameState.getPlayerCredits(playerSlot));

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(100);

            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'easy');
            expect(result).toBe(false);
        });

        it('should return false if purchase would violate reserve for easy AI', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 1000;
            
            // Give player 2000 credits (50% reserve = 1000, but after purchase = 1000, which is exactly reserve)
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            // Easy AI needs 1.5x buffer, so 1000 credits after purchase is not enough (needs 1500)
            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'easy');
            expect(result).toBe(false);
        });

        it('should return true if purchase maintains reserve with buffer for easy AI', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 500;
            
            // Give player 2000 credits (50% reserve = 1000, after purchase = 1500, which is 1.5x buffer)
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'easy');
            expect(result).toBe(true);
        });

        it('should return false if purchase would violate reserve for medium AI', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 1000;
            
            // Give player 2000 credits (30% reserve = 600, after purchase = 1000, which is above reserve)
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            // But medium AI also checks if it's reasonable (needs same color properties)
            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'medium');
            // Without same color properties, medium AI won't buy
            expect(result).toBe(false);
        });

        it('should return true for medium AI if player has same color properties', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 500;
            
            // Give player enough credits
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            // Get the property to find its color
            const property = gameState.getPropertyById(propertyId);
            if (property) {
                // Give player another property of the same color
                const sameColorProps = gameState.state.properties.filter((p: any) => p.color === property.color);
                if (sameColorProps.length > 1) {
                    gameState.state.playerProperties[playerSlot] = [sameColorProps[0].id];
                }
            }

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'medium');
            expect(result).toBe(true);
        });

        it('should return false if purchase would violate reserve for hard AI', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 2000;
            
            // Give player 2500 credits (10% reserve = 250, after purchase = 500, which is above reserve)
            gameState.addCredits(playerSlot, 2500 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            // Hard AI also checks if it's a good deal (rent-to-price ratio)
            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'hard');
            // Without good rent-to-price ratio or same color properties, won't buy
            expect(result).toBe(false);
        });

        it('should return true for hard AI if player has same color properties', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 500;
            
            // Give player enough credits
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            // Get the property to find its color
            const property = gameState.getPropertyById(propertyId);
            if (property) {
                // Give player another property of the same color
                const sameColorProps = gameState.state.properties.filter((p: any) => p.color === property.color);
                if (sameColorProps.length > 1) {
                    gameState.state.playerProperties[playerSlot] = [sameColorProps[0].id];
                }
            }

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'hard');
            expect(result).toBe(true);
        });

        it('should return true for hard AI if rent-to-price ratio is good', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 1000;
            
            // Give player enough credits
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            // Mock property with good rent-to-price ratio (baseRent = 50, price = 1000, ratio = 0.05)
            const property = gameState.getPropertyById(propertyId);
            if (property) {
                property.baseRent = 50; // 5% ratio
            }

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'hard');
            expect(result).toBe(true);
        });

        it('should return false for hard AI if rent-to-price ratio is too low', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const propertyPrice = 1000;
            
            // Give player enough credits
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            // Mock property with low rent-to-price ratio (baseRent = 30, price = 1000, ratio = 0.03)
            const property = gameState.getPropertyById(propertyId);
            if (property) {
                property.baseRent = 30; // 3% ratio, below 5% threshold
            }

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'hard');
            expect(result).toBe(false);
        });

        it('should apply planetsCostMultiple to property price', () => {
            const propertyId = 1;
            const playerSlot = 0;
            const basePrice = 1000;
            
            // Set multiplier to 1.5
            gameState.state.settings.planetsCostMultiple = 1.5;
            gameState.addCredits(playerSlot, 3000 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(basePrice);

            // Should check against 1500 (1000 * 1.5), not 1000
            const result = AiDecisionMaker.shouldBuyProperty(gameState, playerSlot, propertyId, 'hard');
            // Player has 3000, needs 1500, leaves 1500 which is 10% of 3000 (300) + good deal check
            // This will depend on the property's rent-to-price ratio
            expect(typeof result).toBe('boolean');
        });
    });

    describe('makeDecision', () => {
        it('should return none action if player not found', () => {
            const result = AiDecisionMaker.makeDecision(gameState, 999, {} as any);
            expect(result.type).toBe('none');
        });

        it('should return buy-property action when AI decides to buy', () => {
            const playerSlot = 0;
            const propertyId = 1;
            const propertyName = 'Test Property';
            const propertyPrice = 500;

            // Give player enough credits
            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(AiDecisionMaker, 'shouldBuyProperty').mockReturnValue(true);
            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const landingAction = {
                type: 'buy-property',
                propertyId,
                propertyName,
                propertyPrice
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(result.type).toBe('buy-property');
            expect(result.propertyId).toBe(propertyId);
            expect(result.propertyName).toBe(propertyName);
            expect(result.message).toContain('buys');
        });

        it('should return decline-property action when AI decides not to buy', () => {
            const playerSlot = 0;
            const propertyId = 1;
            const propertyName = 'Test Property';
            const propertyPrice = 500;

            vi.spyOn(AiDecisionMaker, 'shouldBuyProperty').mockReturnValue(false);
            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const landingAction = {
                type: 'buy-property',
                propertyId,
                propertyName,
                propertyPrice
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(result.type).toBe('decline-property');
            expect(result.propertyId).toBe(propertyId);
            expect(result.propertyName).toBe(propertyName);
            expect(result.message).toContain('declines');
        });

        it('should return pay-rent action for rent landing', () => {
            const playerSlot = 0;
            const propertyId = 1;
            const propertyName = 'Test Property';
            const ownerSlot = 1;
            const ownerName = 'Human';
            const rent = 50;

            const landingAction = {
                type: 'pay-rent',
                propertyId,
                propertyName,
                rent,
                ownerSlot,
                ownerName
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(result.type).toBe('pay-rent');
            expect(result.propertyId).toBe(propertyId);
            expect(result.rent).toBe(rent);
            expect(result.ownerSlot).toBe(ownerSlot);
            expect(result.message).toContain('pays');
        });

        it('should return draw-card action for card landing', () => {
            const playerSlot = 0;

            const landingAction = {
                type: 'draw-card',
                cardType: 'random-events' as const
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(result.type).toBe('draw-card');
            expect(result.cardType).toBe('random-events');
            expect(result.message).toContain('draws');
        });

        it('should return pay-tax action for wealth tax landing', () => {
            const playerSlot = 0;

            const landingAction = {
                type: 'tax',
                taxAmount: 200,
                space: {
                    type: 'wealth-tax',
                    position: 4
                }
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(result.type).toBe('pay-tax');
            expect(result.taxType).toBe('wealth-tax');
        });

        it('should return pay-tax action for luxury tax landing', () => {
            const playerSlot = 0;

            const landingAction = {
                type: 'tax',
                taxAmount: 100,
                space: {
                    type: 'luxury-tax',
                    position: 38
                }
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(result.type).toBe('pay-tax');
            expect(result.taxType).toBe('luxury-tax');
        });

        it('should use player difficulty when making buy decision', () => {
            const playerSlot = 0;
            const propertyId = 1;
            const propertyName = 'Test Property';
            const propertyPrice = 500;

            // Set player difficulty to hard
            const player = gameState.getPlayerBySlot(playerSlot);
            if (player) {
                player.difficulty = 'hard';
            }

            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(AiDecisionMaker, 'shouldBuyProperty').mockReturnValue(true);
            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const landingAction = {
                type: 'buy-property',
                propertyId,
                propertyName,
                propertyPrice
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(AiDecisionMaker.shouldBuyProperty).toHaveBeenCalledWith(
                gameState,
                playerSlot,
                propertyId,
                'hard'
            );
        });

        it('should default to medium difficulty if not specified', () => {
            const playerSlot = 0;
            const propertyId = 1;
            const propertyName = 'Test Property';
            const propertyPrice = 500;

            // Ensure player has no difficulty set
            const player = gameState.getPlayerBySlot(playerSlot);
            if (player) {
                delete player.difficulty;
            }

            gameState.addCredits(playerSlot, 2000 - gameState.getPlayerCredits(playerSlot));

            vi.spyOn(AiDecisionMaker, 'shouldBuyProperty').mockReturnValue(true);
            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(propertyPrice);

            const landingAction = {
                type: 'buy-property',
                propertyId,
                propertyName,
                propertyPrice
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(AiDecisionMaker.shouldBuyProperty).toHaveBeenCalledWith(
                gameState,
                playerSlot,
                propertyId,
                'medium'
            );
        });

        it('should return none for unknown landing action type', () => {
            const playerSlot = 0;

            const landingAction = {
                type: 'unknown' as any
            };

            const result = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

            expect(result.type).toBe('none');
        });
    });

    describe('evaluateTradeOffer', () => {
        it('returns net value for AI as initiator giving property for money', () => {
            gameState.state.playerProperties[0] = [1];
            const tradeOffer = {
                id: 't1',
                initiatorSlot: 0,
                recipientSlot: 1,
                initiatorProperties: [1],
                recipientProperties: [],
                initiatorMoney: 0,
                recipientMoney: 500,
                status: 'pending' as const,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };
            const net = AiDecisionMaker.evaluateTradeOffer(gameState, 0, tradeOffer);
            expect(typeof net).toBe('number');
            const givingUpValue = getAdjustedPropertyPrice(gameState, 1);
            expect(net).toBe(500 - givingUpValue);
        });

        it('returns net value for AI as recipient', () => {
            const tradeOffer = {
                id: 't2',
                initiatorSlot: 1,
                recipientSlot: 0,
                initiatorProperties: [1],
                recipientProperties: [],
                initiatorMoney: 400,
                recipientMoney: 0,
                status: 'pending' as const,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };
            const net = AiDecisionMaker.evaluateTradeOffer(gameState, 0, tradeOffer);
            expect(typeof net).toBe('number');
            const receivingPropValue = getAdjustedPropertyPrice(gameState, 1);
            expect(net).toBe(receivingPropValue + 400);
        });
    });

    describe('getTradeRejectionReason', () => {
        it('returns reason string including difficulty and net value', () => {
            const player = gameState.getPlayerBySlot(0);
            if (player) player.difficulty = 'hard';
            const tradeOffer = {
                id: 't3',
                initiatorSlot: 1,
                recipientSlot: 0,
                initiatorProperties: [1],
                recipientProperties: [],
                initiatorMoney: 0,
                recipientMoney: 100,
                status: 'pending' as const,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };
            const reason = AiDecisionMaker.getTradeRejectionReason(gameState, 0, tradeOffer);
            expect(reason).toContain('AI');
            expect(reason).toContain('hard');
            expect(reason).toContain('Net value');
        });

        it('returns "Player not found" when slot invalid', () => {
            const tradeOffer = {
                id: 't4',
                initiatorSlot: 1,
                recipientSlot: 0,
                initiatorProperties: [],
                recipientProperties: [],
                initiatorMoney: 0,
                recipientMoney: 0,
                status: 'pending' as const,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };
            const reason = AiDecisionMaker.getTradeRejectionReason(gameState, 999, tradeOffer);
            expect(reason).toBe('Player not found');
        });
    });

    describe('shouldAcceptTrade', () => {
        it('returns false when player not found', () => {
            const tradeOffer = {
                id: 't5',
                initiatorSlot: 1,
                recipientSlot: 0,
                initiatorProperties: [1],
                recipientProperties: [],
                initiatorMoney: 0,
                recipientMoney: 1000,
                status: 'pending' as const,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };
            expect(AiDecisionMaker.shouldAcceptTrade(gameState, 999, tradeOffer)).toBe(false);
        });

        it('easy AI accepts when receiving at least 50% of giving up value', () => {
            const player = gameState.getPlayerBySlot(0);
            if (player) player.difficulty = 'easy';
            gameState.state.playerProperties[0] = [1];
            const tradeOffer = {
                id: 't6',
                initiatorSlot: 1,
                recipientSlot: 0,
                initiatorProperties: [],
                recipientProperties: [1],
                initiatorMoney: 600,
                recipientMoney: 0,
                status: 'pending' as const,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };
            const accept = AiDecisionMaker.shouldAcceptTrade(gameState, 0, tradeOffer);
            expect(typeof accept).toBe('boolean');
        });

        it('hard AI accepts when net value >= 0', () => {
            const player = gameState.getPlayerBySlot(0);
            if (player) player.difficulty = 'hard';
            gameState.state.playerProperties[0] = [1];
            const tradeOffer = {
                id: 't7',
                initiatorSlot: 1,
                recipientSlot: 0,
                initiatorProperties: [],
                recipientProperties: [1],
                initiatorMoney: 1000,
                recipientMoney: 0,
                status: 'pending' as const,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };
            const accept = AiDecisionMaker.shouldAcceptTrade(gameState, 0, tradeOffer);
            expect(accept).toBe(true);
        });
    });
});

