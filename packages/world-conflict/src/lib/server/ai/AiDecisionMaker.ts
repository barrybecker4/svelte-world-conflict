/**
 * AI Decision Maker
 * High-level AI decision logic for soldiers, upgrades, and movement
 */
import type { GameState, Player } from '#lib/game/state/GameState.js';
import type { Command } from '#lib/game/commands/Command.js';
import type { AiPersonalityData } from '#lib/game/entities/AiPersonality.js';
import { BuildCommand } from '#lib/game/commands/BuildCommand.js';
import { EndTurnCommand } from '#lib/game/commands/EndTurnCommand.js';
import { ArmyMoveCommand } from '#lib/game/commands/ArmyMoveCommand.js';
import { miniMaxSearch } from './MiniMaxSearch';
import { templeDangerousness } from './AiHeuristics';
import { TEMPLE_UPGRADES_BY_NAME, type TempleUpgradeDefinition } from '#lib/game/constants/templeUpgradeDefinitions.js';
import { AI_LEVELS, AI_PERSONALITIES, type AiLevel } from '#lib/game/entities/aiPersonalities.js';
import { maxBy, minBy } from '#lib/game/utils/arrayUtils.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';

/**
 * Get AI level for a player from their personality (for per-player difficulty)
 */
function getAiLevelFromPlayer(player: Player): AiLevel {
    const personality = getPlayerPersonality(player);
    return (personality?.level as AiLevel) ?? AI_LEVELS.RUDE;
}

/**
 * Human player slot indices (no personality = human). Used so Evil AIs can collaborate against humans.
 */
function getHumanSlotIndices(state: GameState): number[] {
    return state.players.filter(p => !p.personality && state.regionCount(p) > 0).map(p => p.slotIndex);
}

/**
 * Main entry point for AI move selection
 * Decides whether to build soldiers, upgrades, or move armies
 */
export async function pickAiMove(player: Player, state: GameState): Promise<Command> {
    // Skip players that are no longer in the game
    if (state.regionCount(player) === 0) {
        return new EndTurnCommand(state, player);
    }

    const aiLevel = getAiLevelFromPlayer(player);
    const movesRemaining = state.movesRemaining ?? 1;
    const maxDepthByLevel = GAME_CONSTANTS.AI_MAX_DEPTH_BY_LEVEL[aiLevel.value];
    const depth = maxDepthByLevel >= 10 ? movesRemaining : Math.min(maxDepthByLevel, movesRemaining);
    const maxThinkTime = GAME_CONSTANTS.AI_THINK_TIME_BY_LEVEL[aiLevel.value];
    const humanSlots = getHumanSlotIndices(state);

    // Priority 1: Use move points for army movement (attacks) when we have moves remaining
    if (movesRemaining > 0) {
        const move = await miniMaxSearch(player, state, depth, maxThinkTime, humanSlots);
        if (move instanceof ArmyMoveCommand) {
            return move;
        }
        // Best move was EndTurn; consider spending faith before ending
        // Try upgrades first (strategic investment), then soldiers (tactical).
        // Without this order, aggressive AIs spend all faith on soldiers
        // and never build the upgrades their personality prefers.
        const upgrade = upgradeToBuild(player, state, aiLevel);
        if (upgrade) return upgrade;
        if (shouldBuildSoldier(player, state, aiLevel)) {
            const buildMove = buildSoldierAtBestTemple(player, state, aiLevel);
            if (buildMove) return buildMove;
        }
        return move;
    }
    return new EndTurnCommand(state, player);
}

/**
 * Determine if AI should build a soldier
 */
function shouldBuildSoldier(player: Player, state: GameState, aiLevel: AiLevel): boolean {
    // Do we have a temple to build it in?
    const temples = state.templesForPlayer(player);
    if (temples.length === 0) {
        return false;
    }

    // Get personality preferences
    const personality = getPlayerPersonality(player);
    if (!personality) {
        return false;
    }

    // Get preference for soldiers from personality
    const soldierEagerness = getEffectiveSoldierEagerness(personality, player, state);

    // Calculate the relative cost of buying a soldier now
    const soldierCost = state.soldierCost();
    const playerFaith = state.getPlayerFaith(player.slotIndex);
    const relativeCost = soldierCost / playerFaith;

    if (relativeCost > 1) {
        return false; // Can't afford it
    }

    // See how far behind on soldiers we are compared to other players
    const forces = state.players.map(p => calculateForce(state, p));
    const maxForce = Math.max(...forces);
    const ourForce = calculateForce(state, player);
    const forceDisparity = maxForce / (ourForce || 1);

    // Calculate whether we should build now
    // The further behind we are, the more likely to spend cash on soldiers
    const decisionFactor = forceDisparity * soldierEagerness - relativeCost;
    return decisionFactor >= 0;
}

/**
 * Calculate military force (regions + soldiers)
 */
function calculateForce(state: GameState, player: Player): number {
    return state.regionCount(player) * 2 + state.totalSoldiers(player);
}

/**
 * Build a soldier at the most appropriate temple
 */
function buildSoldierAtBestTemple(player: Player, state: GameState, aiLevel: AiLevel): Command | null {
    const temples = state.templesForPlayer(player);
    if (temples.length === 0) return null;

    // Build at the most dangerous temple (under threat)
    const temple = maxBy(temples, t => templeDangerousness(state, t, aiLevel));
    if (!temple) return null;

    return new BuildCommand(state, player, temple.regionIndex, TEMPLE_UPGRADES_BY_NAME.SOLDIER.index);
}

/**
 * Determine which upgrade to build based on personality
 */
function upgradeToBuild(player: Player, state: GameState, aiLevel: AiLevel): Command | null {
    const personality = getPlayerPersonality(player);
    if (!personality) return null;

    // Do we want an upgrade?
    const desiredUpgrade = findDesiredUpgrade(personality.upgradePreference, player, state);
    if (!desiredUpgrade) {
        return null;
    }

    const desiredLevel = state.rawUpgradeLevel(player, desiredUpgrade);

    // Can we afford it?
    const playerFaith = state.getPlayerFaith(player.slotIndex);
    const cost = desiredUpgrade.cost[desiredLevel] || 0;
    if (playerFaith < cost) {
        return null;
    }

    // Do we have a place to build it?
    const temples = state.templesForPlayer(player);
    const possibleTemplesToUpgrade = temples.filter(temple => {
        return (!temple.upgradeIndex && !desiredLevel) || temple.upgradeIndex === desiredUpgrade.index;
    });

    if (possibleTemplesToUpgrade.length === 0) {
        return null;
    }

    // Pick the safest temple (least threatened)
    const temple = minBy(possibleTemplesToUpgrade, t => templeDangerousness(state, t, aiLevel));
    if (!temple) return null;

    // Build the upgrade!
    return new BuildCommand(state, player, temple.regionIndex, desiredUpgrade.index);
}

/**
 * Find the next upgrade the AI desires based on personality preferences.
 * Prefers putting different upgrades on different temples (diversity) over
 * having multiple temples with the same upgrade.
 */
function findDesiredUpgrade(
    preferredUpgrades: readonly number[],
    player: Player,
    state: GameState
): TempleUpgradeDefinition | null {
    const playerTemples = state.templesForPlayer(player);
    const emptyTemples = playerTemples.filter(t => t.upgradeIndex === undefined);
    const hasEmptyTemple = emptyTemples.length > 0;

    const hasUpgradeType = (upgradeIndex: number) => playerTemples.some(t => t.upgradeIndex === upgradeIndex);
    const canLevelUpgrade = (upgradeIndex: number, upgradeDef: TempleUpgradeDefinition) => {
        const templeWithUpgrade = playerTemples.find(t => t.upgradeIndex === upgradeIndex);
        if (!templeWithUpgrade) return false;
        const currentLevel = templeWithUpgrade.level || 0;
        const maxLevel = upgradeDef.cost.length - 1;
        return currentLevel < maxLevel;
    };

    // First pass: prefer building a new upgrade type we don't have (on an empty temple)
    if (hasEmptyTemple) {
        for (const upgradeIndex of preferredUpgrades) {
            const upgradeDef = Object.values(TEMPLE_UPGRADES_BY_NAME).find(u => u.index === upgradeIndex);
            if (!upgradeDef) continue;
            if (!hasUpgradeType(upgradeIndex)) {
                return upgradeDef;
            }
        }
    }

    // Second pass: level an existing upgrade that is not at max
    for (const upgradeIndex of preferredUpgrades) {
        const upgradeDef = Object.values(TEMPLE_UPGRADES_BY_NAME).find(u => u.index === upgradeIndex);
        if (!upgradeDef) continue;
        if (canLevelUpgrade(upgradeIndex, upgradeDef)) {
            return upgradeDef;
        }
    }

    return null;
}

/**
 * Get the effective soldier eagerness for a personality
 * Returns 1.0 if no more upgrades are desired
 */
function getEffectiveSoldierEagerness(personality: AiPersonalityData, player: Player, state: GameState): number {
    const desiredUpgrade = findDesiredUpgrade(personality.upgradePreference, player, state);

    // If we don't want more upgrades, focus entirely on soldiers
    if (!desiredUpgrade) {
        return 1.0;
    }

    return personality.soldierEagerness;
}

/**
 * Get the AI personality for a player
 */
function getPlayerPersonality(player: Player): AiPersonalityData | null {
    if (!player.personality) {
        return null;
    }

    // Look up personality by name from the AI_PERSONALITIES array
    const personality = AI_PERSONALITIES.find(p => p.name === player.personality);
    return personality || null;
}
