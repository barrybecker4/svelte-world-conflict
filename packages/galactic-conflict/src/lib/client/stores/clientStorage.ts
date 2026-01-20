/**
 * Galactic Conflict client storage
 * Uses the framework's createClientStorage factory with game-specific configuration
 */
import { 
    createClientStorage,
    type GameCreatorInfo as BaseGameCreatorInfo
} from 'multiplayer-framework/shared';

// Galactic Conflict extends the base type with an isCreator flag
export interface GameCreatorInfo extends BaseGameCreatorInfo {
    isCreator: boolean;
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
    
    // Ensure isCreator property exists (default to true for backward compatibility)
    return {
        ...baseInfo,
        isCreator: 'isCreator' in baseInfo ? (baseInfo as GameCreatorInfo).isCreator : true,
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
