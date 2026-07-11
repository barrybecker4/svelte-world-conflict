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
        const die1 = state.rng.nextInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES);
        const die2 = state.rng.nextInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES);

        return {
            die1,
            die2,
            total: die1 + die2,
            isDoubles: die1 === die2
        };
    }

    /**
     * Use wire-authoritative dice when replaying an action; still advance RNG to stay in sync.
     */
    static resolve(state: GalactopolyGameState, authoritativeRoll?: DiceRoll): DiceRoll {
        if (!authoritativeRoll) {
            return this.roll(state);
        }

        state.rng.nextInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES);
        state.rng.nextInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES);

        return {
            die1: authoritativeRoll.die1,
            die2: authoritativeRoll.die2,
            total: authoritativeRoll.total,
            isDoubles: authoritativeRoll.isDoubles ?? authoritativeRoll.die1 === authoritativeRoll.die2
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
