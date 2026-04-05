/**
 * Into the Singularity client storage
 * Uses a single key for the current game (its_creator); player name uses the framework.
 */
import { createClientStorage, type GameCreatorInfo as BaseGameCreatorInfo } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';

// Into the Singularity extends the base type with an isCreator flag
export interface GameCreatorInfo extends BaseGameCreatorInfo {
    isCreator: boolean;
}

const CREATOR_KEY = 'its_creator';
const PLAYER_SETUP_KEY = 'its_player_setup';

const storage = createClientStorage({ prefix: 'its_' });

export function loadPlayerName(): string | null {
    return storage.loadPlayerName();
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

export function savePlayerSetupDraft(setup: unknown): void {
    try {
        localStorage.setItem(PLAYER_SETUP_KEY, JSON.stringify(setup));
    } catch (error) {
        logger.error('Error saving player setup draft:', error);
    }
}

export function saveGameCreator(gameId: string, info: GameCreatorInfo): void {
    try {
        const key = CREATOR_KEY;
        const value = JSON.stringify({ gameId, ...info });
        localStorage.setItem(key, value);
    } catch (error) {
        logger.error('Error saving game creator:', error);
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Failed to save game creator: ${message}`);
    }
}

type StoredCreatorRaw = { gameId: string } & GameCreatorInfo;

function parseCreatorRaw(raw: string): StoredCreatorRaw {
    const parsed = JSON.parse(raw);
    return parsed as StoredCreatorRaw;
}

function validateGameCreatorData(stored: StoredCreatorRaw, gameId: string): GameCreatorInfo | null {
    if (stored.gameId !== gameId) return null;
    if (!('isCreator' in stored) || typeof stored.isCreator !== 'boolean') {
        throw new Error(`Invalid GameCreatorInfo for game ${gameId}: missing or invalid isCreator field`);
    }
    const { gameId: _g, ...data } = stored;
    return data as GameCreatorInfo;
}

function handleLoadGameCreatorError(error: unknown, gameId: string): never {
    if (error instanceof SyntaxError) {
        logger.error('Error loading game creator: invalid JSON', error);
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Corrupt game creator data: ${message}`);
    }
    if (error instanceof Error && error.message.startsWith('Invalid GameCreatorInfo')) {
        throw error;
    }
    logger.error('Error loading game creator:', error);
    throw error;
}

/**
 * Load creator info for the given game. Returns null if no data or different gameId.
 * Throws on parse or validation error (corrupt storage).
 */
export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    const raw = localStorage.getItem(CREATOR_KEY);
    if (!raw) return null;
    try {
        const parsed = parseCreatorRaw(raw);
        return validateGameCreatorData(parsed, gameId);
    } catch (error) {
        handleLoadGameCreatorError(error, gameId);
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

export function hasInstructionBeenShown(instructionKey: string): boolean {
    return storage.hasInstructionBeenShown(instructionKey);
}

export function markInstructionAsShown(instructionKey: string): void {
    storage.markInstructionAsShown(instructionKey);
}
