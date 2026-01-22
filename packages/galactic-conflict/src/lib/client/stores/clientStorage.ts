/**
 * Galactic Conflict client storage
 * Uses the framework's createClientStorage factory with game-specific configuration
 */
import { 
    createClientStorage,
    type GameCreatorInfo as BaseGameCreatorInfo
} from 'multiplayer-framework/shared';
import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PlayerSlot } from '$lib/game/entities/gameTypes';

// Galactic Conflict extends the base type with an isCreator flag
export interface GameCreatorInfo extends BaseGameCreatorInfo {
    isCreator: boolean;
}

// Galactic Conflict game configuration for persistence
export interface GalacticGameConfiguration {
    neutralPlanetCount: number;
    gameDuration: number;
    armadaSpeed: number;
    productionRate: number;
    neutralShipsMin: number;
    neutralShipsMultiplierMax: number;
    playerSlots?: PlayerSlot[];
}

// Create storage instance with Galactic Conflict prefix
const storage = createClientStorage({ prefix: 'gc_' });

// Re-export functions from the storage instance
export function loadPlayerName(): string | null {
    return storage.loadPlayerName();
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

export function saveGameCreator(gameId: string, info: GameCreatorInfo): void {
    storage.saveGameCreator(gameId, info);
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    const baseInfo = storage.loadGameCreator(gameId);
    if (!baseInfo) return null;
    
    // Ensure isCreator property exists (default to false - only explicitly marked creators are creators)
    return {
        ...baseInfo,
        isCreator: 'isCreator' in baseInfo ? (baseInfo as GameCreatorInfo).isCreator : false,
    };
}

// Galactic Conflict uses "clearGameCreator" instead of "removeGameCreator"
export function clearGameCreator(gameId: string): void {
    storage.removeGameCreator(gameId);
}

// First-time instructions
export function hasInstructionBeenShown(instructionKey: string): boolean {
    return storage.hasInstructionBeenShown(instructionKey);
}

export function markInstructionAsShown(instructionKey: string): void {
    storage.markInstructionAsShown(instructionKey);
}

// Game configuration persistence
export function saveGameConfiguration(config: GalacticGameConfiguration): void {
    storage.saveGameConfiguration(config);
}

export function loadGameConfiguration(): GalacticGameConfiguration | null {
    const config = storage.loadGameConfiguration();
    if (!config) return null;

    // Validate the configuration for Galactic Conflict requirements
    if (!isValidConfiguration(config)) {
        console.warn('Invalid stored configuration, ignoring');
        return null;
    }

    return config as GalacticGameConfiguration;
}

function isValidConfiguration(config: any): config is GalacticGameConfiguration {
    if (!config || typeof config !== 'object') {
        return false;
    }

    // Check required fields exist and are valid numbers
    if (
        typeof config.neutralPlanetCount !== 'number' ||
        typeof config.gameDuration !== 'number' ||
        typeof config.armadaSpeed !== 'number' ||
        typeof config.productionRate !== 'number' ||
        typeof config.neutralShipsMin !== 'number' ||
        typeof config.neutralShipsMultiplierMax !== 'number'
    ) {
        return false;
    }

    // Validate ranges
    if (
        config.neutralPlanetCount < 0 ||
        config.neutralPlanetCount > GALACTIC_CONSTANTS.MAX_NEUTRAL_PLANETS ||
        config.gameDuration < GALACTIC_CONSTANTS.GAME_DURATION_MIN_MINUTES ||
        config.gameDuration > GALACTIC_CONSTANTS.GAME_DURATION_MAX_MINUTES ||
        config.armadaSpeed < GALACTIC_CONSTANTS.ARMADA_SPEED_MIN ||
        config.armadaSpeed > GALACTIC_CONSTANTS.ARMADA_SPEED_MAX ||
        config.productionRate < GALACTIC_CONSTANTS.PRODUCTION_RATE_MIN ||
        config.productionRate > GALACTIC_CONSTANTS.PRODUCTION_RATE_MAX ||
        config.neutralShipsMin < 0 ||
        config.neutralShipsMin > 50 ||
        config.neutralShipsMultiplierMax < 0 ||
        config.neutralShipsMultiplierMax > 5
    ) {
        return false;
    }

    // Validate playerSlots if present
    if (config.playerSlots !== undefined) {
        if (!Array.isArray(config.playerSlots)) {
            return false;
        }
        if (
            !config.playerSlots.every(
                (slot: any) =>
                    typeof slot === 'object' &&
                    typeof slot.slotIndex === 'number' &&
                    typeof slot.type === 'string'
            )
        ) {
            return false;
        }
    }

    return true;
}
