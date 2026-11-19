/**
 * Galactic Conflict client storage
 * Uses a single key for the latest game (gc_creator); player name, config, and instructions use the framework.
 */
import { createClientStorage, type GameCreatorInfo as BaseGameCreatorInfo } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';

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

const CREATOR_KEY = 'gc_creator';

const storage = createClientStorage({ prefix: 'gc_' });

export function loadPlayerName(): string | null {
    return storage.loadPlayerName();
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

export function saveGameCreator(gameId: string, info: GameCreatorInfo): void {
    try {
        localStorage.setItem(CREATOR_KEY, JSON.stringify({ gameId, ...info }));
    } catch (error) {
        logger.error('Error saving game creator:', error);
        throw new Error(`Failed to save game creator: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    try {
        const raw = localStorage.getItem(CREATOR_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw) as { gameId: string } & GameCreatorInfo;
        if (stored.gameId !== gameId) return null;
        const { gameId: _g, ...data } = stored;
        return {
            ...data,
            isCreator: 'isCreator' in data ? data.isCreator : false
        };
    } catch (error) {
        logger.error('Error loading game creator:', error);
        return null;
    }
}

export function clearGameCreator(_gameId?: string): void {
    try {
        localStorage.removeItem(CREATOR_KEY);
    } catch (error) {
        logger.error('Error clearing game creator:', error);
    }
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
    // Galactic slots use a richer shape than the framework's PlayerSlotConfig.
    storage.saveGameConfiguration(config as unknown as Parameters<typeof storage.saveGameConfiguration>[0]);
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
                    typeof slot === 'object' && typeof slot.slotIndex === 'number' && typeof slot.type === 'string'
            )
        ) {
            return false;
        }
    }

    return true;
}
