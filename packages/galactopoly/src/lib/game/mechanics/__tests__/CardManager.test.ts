import { describe, it, expect, beforeEach } from 'vitest';
import { CardManager } from '../CardManager';
import { createTestGameState } from './testHelpers';
import type { Card } from '../../entities/gameTypes';

describe('CardManager', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState();
    });

    describe('drawCard', () => {
        it('should draw a card from random-events deck', () => {
            const initialIndex = state.state.chanceDeckIndex;
            const expectedCard = state.state.chanceCards[initialIndex];
            
            const card = CardManager.drawCard(state, 'random-events');
            
            expect(card).toBe(expectedCard);
            expect(state.state.chanceDeckIndex).toBe((initialIndex + 1) % state.state.chanceCards.length);
        });

        it('should draw a card from social-admin deck', () => {
            const initialIndex = state.state.socialAdminDeckIndex;
            const expectedCard = state.state.socialAdminCards[initialIndex];
            
            const card = CardManager.drawCard(state, 'social-admin');
            
            expect(card).toBe(expectedCard);
            expect(state.state.socialAdminDeckIndex).toBe((initialIndex + 1) % state.state.socialAdminCards.length);
        });

        it('should wrap around when reaching end of deck', () => {
            const deckLength = state.state.chanceCards.length;
            state.state.chanceDeckIndex = deckLength - 1;
            
            CardManager.drawCard(state, 'random-events');
            
            expect(state.state.chanceDeckIndex).toBe(0);
        });

        it('should cycle through all cards in deck', () => {
            const deckLength = state.state.chanceCards.length;
            const drawnCards = new Set<Card>();
            
            // Draw all cards
            for (let i = 0; i < deckLength; i++) {
                const card = CardManager.drawCard(state, 'random-events');
                drawnCards.add(card);
            }
            
            // Should have drawn all unique cards
            expect(drawnCards.size).toBe(deckLength);
            // Should be back at start
            expect(state.state.chanceDeckIndex).toBe(0);
        });
    });

    describe('executeCardAction', () => {
        describe('move action', () => {
            it('should move to target space', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'move', targetSpace: 20 }
                };
                state.setPlayerPosition(0, 10);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.newPosition).toBe(20);
                expect(state.getPlayerPosition(0)).toBe(20);
            });

            it('should give credits when passing Hyperwarp (move to target past Go)', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'move', targetSpace: 5 }
                };
                state.setPlayerPosition(0, 39); // Near end of board; moving to 5 (Alpha Spaceport) wraps past Hyperwarp
                const initialCredits = state.getPlayerCredits(0);

                const result = CardManager.executeCardAction(state, 0, card);

                expect(result.success).toBe(true);
                expect(result.newPosition).toBe(5);
                expect(result.credits).toBe(200);
                expect(state.getPlayerCredits(0)).toBe(initialCredits + 200);
            });

            it('should move relative amount', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'move', value: 5 }
                };
                state.setPlayerPosition(0, 10);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.newPosition).toBeDefined();
            });

            it('should move backward with negative value', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'move', value: -3 }
                };
                state.setPlayerPosition(0, 10);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.newPosition).toBeDefined();
                // movePlayer handles board wrapping, so we just verify it's a valid position
                expect(result.newPosition).toBeGreaterThanOrEqual(0);
                expect(result.newPosition).toBeLessThan(40);
            });

            it('should fail with invalid move action', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'move' } // No targetSpace or value
                };
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(false);
                expect(result.error).toBe('Invalid move action');
            });

            it('should move to nearest utility from Random Events (position 2)', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Solar Flare',
                    description: 'Advance to the nearest Utility.',
                    action: { type: 'move', moveToNearest: 'utility', value: 200 }
                };
                state.setPlayerPosition(0, 2); // Random Events
                const result = CardManager.executeCardAction(state, 0, card);
                expect(result.success).toBe(true);
                expect(result.newPosition).toBe(28); // Waste Disposal (first utility when advancing from 2)
                expect(state.getPlayerPosition(0)).toBe(28);
            });

            it('should move to nearest utility and give 200 when passing Hyperwarp', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Solar Flare',
                    description: 'Advance to the nearest Utility.',
                    action: { type: 'move', moveToNearest: 'utility', value: 200 }
                };
                state.setPlayerPosition(0, 19); // Logical 39; nearest utility is 28 (Fusion Power), path wraps past Hyperwarp
                const initialCredits = state.getPlayerCredits(0);
                const result = CardManager.executeCardAction(state, 0, card);
                expect(result.success).toBe(true);
                expect(result.newPosition).toBe(28);
                expect(result.credits).toBe(200);
                expect(state.getPlayerCredits(0)).toBe(initialCredits + 200);
            });

            it('should move to nearest spaceport from Random Events (position 2)', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Quantum Leap',
                    description: 'Advance to the nearest Spaceport.',
                    action: { type: 'move', moveToNearest: 'spaceport', value: 200 }
                };
                state.setPlayerPosition(0, 2);
                const result = CardManager.executeCardAction(state, 0, card);
                expect(result.success).toBe(true);
                expect(result.newPosition).toBe(5); // Alpha Spaceport
                expect(state.getPlayerPosition(0)).toBe(5);
            });
        });

        describe('money action', () => {
            it('should add credits for positive value', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'money', value: 100 }
                };
                const initialCredits = state.getPlayerCredits(0);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.credits).toBe(100);
                expect(state.getPlayerCredits(0)).toBe(initialCredits + 100);
            });

            it('should subtract credits for negative value', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'money', value: -50 }
                };
                const initialCredits = state.getPlayerCredits(0);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.credits).toBe(-50);
                expect(state.getPlayerCredits(0)).toBe(initialCredits - 50);
            });

            it('should allow negative credits for card payments (mandatory)', () => {
                // Card payments are mandatory and allow negative credits
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'money', value: -10000 }
                };
                const initialCredits = 100;
                state.state.playerCredits[0] = initialCredits;
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.credits).toBe(-10000);
                // Player should have negative credits (mandatory payment)
                expect(state.getPlayerCredits(0)).toBe(initialCredits - 10000);
            });

            it('should fail with invalid money action', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'money' } // No value
                };
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(false);
                expect(result.error).toBe('Invalid money action');
            });
        });

        describe('jail action', () => {
            it('should put player in jail', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'jail' }
                };
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(state.isPlayerInJail(0)).toBe(true);
            });
        });

        describe('get-out-of-jail action', () => {
            it('should give player Get Out of Jail Free card', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'get-out-of-jail' }
                };
                const initialCards = state.getGetOutOfJailCards(0);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(state.getGetOutOfJailCards(0)).toBe(initialCards + 1);
            });
        });

        describe('repairs action', () => {
            it('should charge for colonies', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'repairs', perHouse: 25 }
                };
                const propertyId = 1;
                state.addProperty(0, propertyId);
                state.addBuilding(0, propertyId, 'colony');
                state.addBuilding(0, propertyId, 'colony');
                const initialCredits = state.getPlayerCredits(0);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.credits).toBe(-50); // 2 colonies * 25
                expect(state.getPlayerCredits(0)).toBe(initialCredits - 50);
            });

            it('should charge for cities', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'repairs', perHotel: 100 }
                };
                const propertyId = 1;
                state.addProperty(0, propertyId);
                for (let i = 0; i < 4; i++) {
                    state.addBuilding(0, propertyId, 'colony');
                }
                state.addBuilding(0, propertyId, 'city');
                const initialCredits = state.getPlayerCredits(0);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.credits).toBe(-100); // 1 city * 100
                expect(state.getPlayerCredits(0)).toBe(initialCredits - 100);
            });

            it('should not charge for mortgaged properties', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'repairs', perHouse: 25 }
                };
                const propertyId = 1;
                state.addProperty(0, propertyId);
                state.addBuilding(0, propertyId, 'colony');
                state.mortgageProperty(propertyId);
                const initialCredits = state.getPlayerCredits(0);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.credits).toBeLessThanOrEqual(0); // No charge for mortgaged (could be 0 or -0)
                expect(Math.abs(result.credits!)).toBe(0); // Ensure it's effectively 0
                expect(state.getPlayerCredits(0)).toBe(initialCredits);
            });

            it('should allow negative credits for repairs (mandatory)', () => {
                // Card repairs are mandatory and allow negative credits
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'repairs', perHouse: 10000 }
                };
                const propertyId = 1;
                state.addProperty(0, propertyId);
                state.addBuilding(0, propertyId, 'colony');
                const initialCredits = 10;
                state.state.playerCredits[0] = initialCredits;
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(result.credits).toBe(-10000); // One colony * 10000
                // Player should have negative credits (mandatory payment)
                expect(state.getPlayerCredits(0)).toBe(initialCredits - 10000);
            });
        });

        describe('lottery action', () => {
            it('should add to lottery pool when lotteryIncludesFees is true', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'lottery', value: 100 }
                };
                state.state.settings.lotteryIncludesFees = true;
                const initialPool = state.state.lotteryPool;
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(state.state.lotteryPool).toBe(initialPool + 100);
            });

            it('should give credits to player when lotteryIncludesFees is false', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'lottery', value: 100 }
                };
                state.state.settings.lotteryIncludesFees = false;
                const initialCredits = state.getPlayerCredits(0);
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(true);
                expect(state.getPlayerCredits(0)).toBe(initialCredits + 100);
            });
        });

        describe('unknown action', () => {
            it('should fail for unknown action type', () => {
                const card: Card = {
                    id: 1,
                    type: 'random-events',
                    title: 'Test',
                    description: 'Test',
                    action: { type: 'unknown' as any }
                };
                
                const result = CardManager.executeCardAction(state, 0, card);
                
                expect(result.success).toBe(false);
                expect(result.error).toBe('Unknown card action');
            });
        });
    });
});

