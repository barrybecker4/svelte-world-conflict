/**
 * World Conflict client storage
 * Uses a single key for the current game (wc_creator); player name, config, and instructions use the framework.
 */
import {
    createClientStorage,
    type GameCreatorInfo as BaseGameCreatorInfo,
    type GameConfiguration as BaseGameConfiguration,
    type PlayerSlotConfig,
    type FirstTimeInstructions,
    logger
} from 'multiplayer-framework/shared';

// Re-export framework types
export type { PlayerSlotConfig, FirstTimeInstructions };

// World Conflict extends the base type with an isCreator flag
export interface GameCreatorInfo extends BaseGameCreatorInfo {
    isCreator: boolean;
}

// World Conflict GameConfiguration has required fields
export interface GameConfiguration {
    aiDifficulty: string;
    maxTurns: number;
    timeLimit: number;
    mapSize: string;
    playerSlots: PlayerSlotConfig[];
}

const CREATOR_KEY = 'wc_creator';

// Create storage instance with World Conflict prefix
const storage = createClientStorage({ prefix: 'wc_' });

// Re-export functions from the storage instance
export function loadPlayerName(): string {
    return storage.loadPlayerName() ?? '';
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

export function saveGameCreator(gameId: string, creatorInfo: GameCreatorInfo): void {
    try {
        localStorage.setItem(CREATOR_KEY, JSON.stringify({ gameId, ...creatorInfo }));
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
        } as GameCreatorInfo;
    } catch (error) {
        logger.error('Error loading game creator:', error);
        return null;
    }
}

export function removeGameCreator(_gameId?: string): void {
    try {
        localStorage.removeItem(CREATOR_KEY);
    } catch (error) {
        logger.error('Error clearing game creator:', error);
    }
}

export function saveGameConfiguration(config: GameConfiguration): void {
    storage.saveGameConfiguration(config);
}

export function loadGameConfiguration(): GameConfiguration | null {
    const config = storage.loadGameConfiguration();
    if (!config) return null;

    // Validate the configuration for World Conflict requirements
    if (!isValidConfiguration(config)) {
        logger.warn('Invalid stored configuration, ignoring');
        return null;
    }

    return config as GameConfiguration;
}

function isValidConfiguration(config: BaseGameConfiguration): config is GameConfiguration {
    if (!config || typeof config !== 'object') {
        return false;
    }

    // Check required fields exist
    if (
        typeof config.aiDifficulty !== 'string' ||
        typeof config.maxTurns !== 'number' ||
        typeof config.timeLimit !== 'number' ||
        typeof config.mapSize !== 'string' ||
        !Array.isArray(config.playerSlots)
    ) {
        return false;
    }

    // Validate player slots
    if (
        !config.playerSlots.every(
            slot =>
                typeof slot === 'object' &&
                typeof slot.slotIndex === 'number' &&
                typeof slot.type === 'string' &&
                typeof slot.customName === 'string'
        )
    ) {
        return false;
    }

    return true;
}

// First-time instructions
export function hasInstructionBeenShown(instructionKey: string): boolean {
    return storage.hasInstructionBeenShown(instructionKey);
}

export function markInstructionAsShown(instructionKey: string): void {
    storage.markInstructionAsShown(instructionKey);
}
