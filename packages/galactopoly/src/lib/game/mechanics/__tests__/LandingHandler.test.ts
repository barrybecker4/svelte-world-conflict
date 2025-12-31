import { describe, it, expect, beforeEach } from 'vitest';
import { LandingHandler } from '../LandingHandler';
import { createTestGameState, createPropertyOwnershipScenario } from './testHelpers';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../../constants/boardLayout';
import { PROPERTIES } from '../../constants/properties';
import { RentCalculator } from '../RentCalculator';

describe('LandingHandler', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState();
    });

    describe('handleLanding', () => {
        describe('go-to-prison space', () => {
            it('should return go-to-jail action for go-to-prison space', () => {
                const space = state.getBoardSpaceAtPosition(30); // Go to Prison space
                if (!space || space.type !== 'go-to-prison') {
                    // Find the go-to-prison space
                    const goToPrisonSpace = state.state.board.find(s => s.type === 'go-to-prison');
                    if (goToPrisonSpace) {
                        const action = LandingHandler.handleLanding(state, 0, goToPrisonSpace.position);
                        expect(action.type).toBe('go-to-jail');
                        expect(action.space).toBeDefined();
                    }
                } else {
                    const action = LandingHandler.handleLanding(state, 0, space.position);
                    expect(action.type).toBe('go-to-jail');
                    expect(action.space).toBeDefined();
                }
            });
        });

        describe('card spaces', () => {
            it('should return draw-card action for random-events space', () => {
                const randomEventsSpace = state.state.board.find(s => s.type === 'random-events');
                if (randomEventsSpace) {
                    const action = LandingHandler.handleLanding(state, 0, randomEventsSpace.position);
                    
                    expect(action.type).toBe('draw-card');
                    expect(action.cardType).toBe('random-events');
                    expect(action.space).toBeDefined();
                }
            });

            it('should return draw-card action for social-admin space', () => {
                const socialAdminSpace = state.state.board.find(s => s.type === 'social-admin');
                if (socialAdminSpace) {
                    const action = LandingHandler.handleLanding(state, 0, socialAdminSpace.position);
                    
                    expect(action.type).toBe('draw-card');
                    expect(action.cardType).toBe('social-admin');
                    expect(action.space).toBeDefined();
                }
            });
        });

        describe('hyperwarp space', () => {
            it('should return hyperwarp action when landing on hyperwarp', () => {
                const hyperwarpSpace = state.state.board.find(s => s.type === 'hyperwarp');
                if (hyperwarpSpace) {
                    const action = LandingHandler.handleLanding(state, 0, hyperwarpSpace.position);
                    
                    expect(action.type).toBe('hyperwarp');
                    expect(action.space).toBeDefined();
                }
            });
        });

        describe('lottery space', () => {
            it('should return lottery action when landing on lottery space', () => {
                const lotterySpace = state.state.board.find(s => s.type === 'lottery');
                if (lotterySpace) {
                    const action = LandingHandler.handleLanding(state, 0, lotterySpace.position);
                    
                    expect(action.type).toBe('lottery');
                    expect(action.space).toBeDefined();
                }
            });
        });

        describe('tax spaces', () => {
            it('should return tax action for wealth-tax space', () => {
                const wealthTaxSpace = state.state.board.find(s => s.type === 'wealth-tax');
                if (wealthTaxSpace) {
                    const action = LandingHandler.handleLanding(state, 0, wealthTaxSpace.position);
                    
                    expect(action.type).toBe('tax');
                    expect(action.taxAmount).toBeDefined();
                    expect(action.taxAmount).toBeGreaterThan(0);
                }
            });

            it('should calculate wealth tax as 10% of hyperwarp amount', () => {
                const wealthTaxSpace = state.state.board.find(s => s.type === 'wealth-tax');
                if (wealthTaxSpace) {
                    const expectedTax = Math.floor(state.state.settings.hyperwarpPassingAmount * 0.1);
                    const action = LandingHandler.handleLanding(state, 0, wealthTaxSpace.position);
                    
                    expect(action.type).toBe('tax');
                    expect(action.taxAmount).toBe(expectedTax);
                }
            });

            it('should return tax action for luxury-tax space', () => {
                const luxuryTaxSpace = state.state.board.find(s => s.type === 'luxury-tax');
                if (luxuryTaxSpace) {
                    const action = LandingHandler.handleLanding(state, 0, luxuryTaxSpace.position);
                    
                    expect(action.type).toBe('tax');
                    expect(action.taxAmount).toBe(75); // Fixed luxury tax
                }
            });
        });

        describe('property spaces', () => {
            it('should return buy-property action for unowned property', () => {
                const property = PROPERTIES[0];
                const propertySpace = state.state.board.find(s => s.position === property.position);
                if (propertySpace) {
                    const action = LandingHandler.handleLanding(state, 0, property.position);
                    
                    expect(action.type).toBe('buy-property');
                    expect(action.propertyId).toBe(property.id);
                    expect(action.propertyPrice).toBeDefined();
                    expect(action.propertyName).toBeDefined();
                }
            });

            it('should return none action when player owns the property', () => {
                const property = PROPERTIES[0];
                state.addProperty(0, property.id);
                const propertySpace = state.state.board.find(s => s.position === property.position);
                if (propertySpace) {
                    const action = LandingHandler.handleLanding(state, 0, property.position);
                    
                    expect(action.type).toBe('none');
                }
            });

            it('should return pay-rent action for owned property', () => {
                const property = PROPERTIES[0];
                state.addProperty(1, property.id); // Owned by player 1
                const diceRoll = 7;
                const expectedRent = RentCalculator.calculateRent(state, property.id, 1, diceRoll);
                const propertySpace = state.state.board.find(s => s.position === property.position);
                if (propertySpace) {
                    const action = LandingHandler.handleLanding(state, 0, property.position, diceRoll);
                    
                    expect(action.type).toBe('pay-rent');
                    expect(action.propertyId).toBe(property.id);
                    expect(action.ownerSlot).toBe(1);
                    expect(action.rent).toBe(expectedRent);
                    expect(action.diceRoll).toBe(diceRoll);
                }
            });

            it('should handle spaceport properties', () => {
                const spaceport = SPACEPORT_PROPERTIES[0];
                const spaceportSpace = state.state.board.find(s => s.position === spaceport.position);
                if (spaceportSpace) {
                    const action = LandingHandler.handleLanding(state, 0, spaceport.position);
                    
                    expect(action.type).toBe('buy-property');
                    expect(action.propertyId).toBe(spaceport.id);
                }
            });

            it('should handle utility properties', () => {
                const utility = UTILITY_PROPERTIES[0];
                const utilitySpace = state.state.board.find(s => s.position === utility.position);
                if (utilitySpace) {
                    const action = LandingHandler.handleLanding(state, 0, utility.position);
                    
                    expect(action.type).toBe('buy-property');
                    expect(action.propertyId).toBe(utility.id);
                }
            });

            it('should calculate rent for owned spaceport', () => {
                const spaceport = SPACEPORT_PROPERTIES[0];
                state.addProperty(1, spaceport.id);
                const expectedRent = RentCalculator.calculateSpaceportRent(state, spaceport.id, 1);
                const spaceportSpace = state.state.board.find(s => s.position === spaceport.position);
                if (spaceportSpace) {
                    const action = LandingHandler.handleLanding(state, 0, spaceport.position);
                    
                    expect(action.type).toBe('pay-rent');
                    expect(action.rent).toBe(expectedRent);
                }
            });

            it('should calculate rent for owned utility with dice roll', () => {
                const utility = UTILITY_PROPERTIES[0];
                state.addProperty(1, utility.id);
                const diceRoll = 8;
                const expectedRent = RentCalculator.calculateUtilityRent(state, utility.id, 1, diceRoll);
                const utilitySpace = state.state.board.find(s => s.position === utility.position);
                if (utilitySpace) {
                    const action = LandingHandler.handleLanding(state, 0, utility.position, diceRoll);
                    
                    expect(action.type).toBe('pay-rent');
                    expect(action.rent).toBe(expectedRent);
                    expect(action.diceRoll).toBe(diceRoll);
                }
            });
        });

        describe('interstellar-prison space', () => {
            it('should return none action when just visiting prison', () => {
                const prisonSpace = state.state.board.find(s => s.type === 'interstellar-prison');
                if (prisonSpace) {
                    const action = LandingHandler.handleLanding(state, 0, prisonSpace.position);
                    
                    expect(action.type).toBe('none');
                    expect(action.space).toBeDefined();
                }
            });
        });

        describe('invalid positions', () => {
            it('should return none action for invalid position', () => {
                const action = LandingHandler.handleLanding(state, 0, 999);
                
                expect(action.type).toBe('none');
            });
        });
    });
});

