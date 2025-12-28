/**
 * Dice rolling mechanics for Galactopoly
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';

export interface DiceRoll {
    die1: number;
    die2: number;
    total: number;
    isDoubles: boolean;
}

export class DiceRoller {
    /**
     * Roll two dice
     */
    static roll(state: GalactopolyGameState): DiceRoll {
        const die1 = state.rng.randomInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES + 1);
        const die2 = state.rng.randomInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES + 1);
        
        return {
            die1,
            die2,
            total: die1 + die2,
            isDoubles: die1 === die2
        };
    }

    /**
     * Check if player should go to jail for rolling 3 doubles in a row
     */
    static checkTripleDoubles(state: GalactopolyGameState, isDoubles: boolean): boolean {
        if (isDoubles) {
            state.state.doublesCount += 1;
            if (state.state.doublesCount >= 3) {
                state.state.doublesCount = 0;
                return true; // Go to jail
            }
        } else {
            state.state.doublesCount = 0;
        }
        return false;
    }
}

