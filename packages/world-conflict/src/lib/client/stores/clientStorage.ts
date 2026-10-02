/**
 * World Conflict client storage
 * Seat identity is stored per game (wc_creator:<gameId>); player name, config, and instructions use the framework.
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

// Create storage instance with World Conflict prefix
const storage = createClientStorage({ prefix: 'wc_' });

// Re-export functions from the storage instance
export function loadPlayerName(): string {
    return storage.loadPlayerName() ?? '';
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

/**
 * Seat identity ("which slot am I in this game") is stored per game under `wc_creator:<gameId>`.
 * It used to be one global `wc_creator` key, so joining or creating another game in the same
 * browser profile (another tab, or several players sharing a profile) overwrote or cleared the
 * seat for every other game. The legacy key is still read, but only when its gameId matches, and
 * is migrated to the per-game key on first read.
 */
export const LEGACY_CREATOR_KEY = 'wc_creator';
const CREATOR_KEY_PREFIX = 'wc_creator:';
/** Keep at most this many per-game seat entries; older ones are pruned on save. */
export const MAX_CREATOR_ENTRIES = 20;

export function creatorKey(gameId: string): string {
    return `${CREATOR_KEY_PREFIX}${gameId}`;
}

type StoredCreator = { gameId: string; savedAt?: number } & GameCreatorInfo;

function parseStored(raw: string | null): StoredCreator | null {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as StoredCreator;
        return parsed && typeof parsed === 'object' && typeof parsed.gameId === 'string' ? parsed : null;
    } catch {
        return null;
    }
}

function toCreatorInfo(stored: StoredCreator): GameCreatorInfo {
    const { gameId: _g, savedAt: _s, ...data } = stored;
    return {
        ...data,
        isCreator: 'isCreator' in data ? data.isCreator : false
    } as GameCreatorInfo;
}

/** Remove the oldest per-game seat entries beyond MAX_CREATOR_ENTRIES. */
function pruneCreatorEntries(): void {
    const entries: { key: string; savedAt: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(CREATOR_KEY_PREFIX)) continue;
        entries.push({ key, savedAt: parseStored(localStorage.getItem(key))?.savedAt ?? 0 });
    }
    if (entries.length <= MAX_CREATOR_ENTRIES) return;
    entries.sort((a, b) => b.savedAt - a.savedAt);
    for (const { key } of entries.slice(MAX_CREATOR_ENTRIES)) {
        localStorage.removeItem(key);
    }
}

export function saveGameCreator(gameId: string, creatorInfo: GameCreatorInfo): void {
    try {
        const stored: StoredCreator = { ...creatorInfo, gameId, savedAt: Date.now() };
        localStorage.setItem(creatorKey(gameId), JSON.stringify(stored));
        if (parseStored(localStorage.getItem(LEGACY_CREATOR_KEY))?.gameId === gameId) {
            localStorage.removeItem(LEGACY_CREATOR_KEY);
        }
        pruneCreatorEntries();
    } catch (error) {
        logger.error('Error saving game creator:', error);
        throw new Error(`Failed to save game creator: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    try {
        const stored = parseStored(localStorage.getItem(creatorKey(gameId)));
        if (stored?.gameId === gameId) return toCreatorInfo(stored);

        // Legacy single-key entry (games in progress before per-game keys): use it only if it is for
        // this game, and migrate it so other games can no longer clobber it.
        const legacy = parseStored(localStorage.getItem(LEGACY_CREATOR_KEY));
        if (legacy?.gameId !== gameId) return null;
        const info = toCreatorInfo(legacy);
        try {
            saveGameCreator(gameId, info);
        } catch {
            // Migration is best-effort; the legacy entry still answers this read.
        }
        return info;
    } catch (error) {
        logger.error('Error loading game creator:', error);
        return null;
    }
}

/** Forget this browser's seat in one game (other games' seats are untouched). */
export function removeGameCreator(gameId: string): void {
    try {
        localStorage.removeItem(creatorKey(gameId));
        if (parseStored(localStorage.getItem(LEGACY_CREATOR_KEY))?.gameId === gameId) {
            localStorage.removeItem(LEGACY_CREATOR_KEY);
        }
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
