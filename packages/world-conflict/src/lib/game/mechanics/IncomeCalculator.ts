import type { Player } from '#lib/game/entities/gameTypes.js';
import type { GameState } from '#lib/game/state/GameState.js';
import { Temple } from '#lib/game/entities/Temple.js';

/**
 * Calculates end-of-turn faith income for a player based on their controlled regions and temples.
 *
 * End-of-turn faith income rules:
 * 1. One faith for each region owned
 * 2. One faith for each soldier stationed at owned temples (soldiers praying)
 * 3. Water temples provide percentage bonus to total income
 *
 * Note: Combat faith is awarded separately in ArmyMoveCommand:
 * - Attacker earns 1 faith per defending soldier killed
 * - Defender earns 1 faith per soldier lost defending their region
 */
export class IncomeCalculator {
    /**
     * Calculate the total faith income for a player
     * @param state The current game state
     * @param player The player to calculate income for
     * @returns The total faith income amount
     */
    static calculateIncome(state: GameState, player: Player): number {
        const regionCount = state.regionCount(player);

        // Calculate soldiers praying at temples (soldiers stationed at temple regions owned by player)
        const soldiersAtTemples = this.countSoldiersPrayingAtTemples(state, player);

        const baseIncome = regionCount + soldiersAtTemples;

        // Apply Water temple percentage bonuses
        const waterBonusPercent = this.calculateWaterTempleBonus(state, player);

        const totalIncome = Math.floor(baseIncome * (1 + waterBonusPercent / 100));

        return totalIncome;
    }

    /**
     * Count soldiers stationed at temples owned by the player
     * @param state The current game state
     * @param player The player to count soldiers for
     * @returns The number of soldiers praying at temples
     */
    private static countSoldiersPrayingAtTemples(state: GameState, player: Player): number {
        let soldiersAtTemples = 0;

        // Iterate through all regions to find owned temple regions
        for (const regionIndex in state.templesByRegion) {
            const regionIdx = parseInt(regionIndex);
            const temple = state.templesByRegion[regionIdx];

            // Check if player owns this temple region
            if (temple && state.isOwnedBy(regionIdx, player)) {
                // Count soldiers at this temple region
                const soldiers = state.soldiersByRegion[regionIdx];
                if (soldiers && soldiers.length > 0) {
                    // All soldiers at owned temple regions generate faith
                    soldiersAtTemples += soldiers.length;
                }
            }
        }

        return soldiersAtTemples;
    }

    /**
     * Calculate total Water temple income bonus percentage
     * @param state The current game state
     * @param player The player to calculate bonus for
     * @returns The total percentage bonus from Water temples
     */
    private static calculateWaterTempleBonus(state: GameState, player: Player): number {
        let waterBonusPercent = 0;

        for (const regionIndex in state.templesByRegion) {
            const regionIdx = parseInt(regionIndex);
            const templeData = state.templesByRegion[regionIdx];

            if (templeData && state.isOwnedBy(regionIdx, player)) {
                const temple = Temple.deserialize(templeData);
                const incomeBonus = temple.getIncomeBonus();
                if (incomeBonus > 0) {
                    waterBonusPercent += incomeBonus;
                }
            }
        }

        return waterBonusPercent;
    }
}
