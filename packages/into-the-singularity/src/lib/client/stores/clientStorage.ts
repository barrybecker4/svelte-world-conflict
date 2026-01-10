/**
 * Into the Singularity client storage
 * Uses the framework's createClientStorage factory with game-specific configuration
 */
import { 
    createClientStorage,
    type GameCreatorInfo as BaseGameCreatorInfo
} from 'multiplayer-framework/shared';

// Into the Singularity extends the base type with an isCreator flag
export interface GameCreatorInfo extends BaseGameCreatorInfo {
    isCreator: boolean;
    playerSlotIndex?: number;
}

// Create storage instance with Into the Singularity prefix
const storage = createClientStorage({ prefix: 'its_' });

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
        playerSlotIndex: 'playerSlotIndex' in baseInfo ? (baseInfo as GameCreatorInfo).playerSlotIndex : undefined,
    };
}

export function removeGameCreator(gameId: string): void {
    storage.removeGameCreator(gameId);
}
