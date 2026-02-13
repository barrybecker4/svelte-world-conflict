/**
 * Into the Singularity client storage
 * Uses a single key for the current game (its_creator); player name uses the framework.
 */
import {
    createClientStorage,
    type GameCreatorInfo as BaseGameCreatorInfo
} from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';

// Into the Singularity extends the base type with an isCreator flag
export interface GameCreatorInfo extends BaseGameCreatorInfo {
    isCreator: boolean;
}

const CREATOR_KEY = 'its_creator';

const storage = createClientStorage({ prefix: 'its_' });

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

/**
 * Load creator info for the given game. Returns null if no data or different gameId.
 * Throws on parse or validation error (corrupt storage).
 */
export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    const raw = localStorage.getItem(CREATOR_KEY);
    if (!raw) return null;
    try {
        const stored = JSON.parse(raw) as { gameId: string } & GameCreatorInfo;
        if (stored.gameId !== gameId) return null;
        const { gameId: _g, ...data } = stored;
        if (!('isCreator' in data) || typeof data.isCreator !== 'boolean') {
            throw new Error(`Invalid GameCreatorInfo for game ${gameId}: missing or invalid isCreator field`);
        }
        return data as GameCreatorInfo;
    } catch (error) {
        if (error instanceof SyntaxError) {
            logger.error('Error loading game creator: invalid JSON', error);
            throw new Error(`Corrupt game creator data: ${error instanceof Error ? error.message : String(error)}`);
        }
        if (error instanceof Error && error.message.startsWith('Invalid GameCreatorInfo')) {
            throw error;
        }
        logger.error('Error loading game creator:', error);
        throw error;
    }
}

export function removeGameCreator(_gameId?: string): void {
    try {
        localStorage.removeItem(CREATOR_KEY);
    } catch (error) {
        logger.error('Error clearing game creator:', error);
        throw error;
    }
}
