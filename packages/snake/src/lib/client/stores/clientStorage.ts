import { createClientStorage, logger } from 'multiplayer-framework/shared';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

export interface GameCreatorInfo {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
}

export interface SnakeGameConfiguration {
    playerSlots?: PlayerSlot[];
    settings?: GameSettings;
}

/** Per-tab seat identity (#482): sessionStorage so a second tab does not reuse this seat. */
const CREATOR_PREFIX = 'sn_creator:';
const creatorKey = (gameId: string) => `${CREATOR_PREFIX}${gameId}`;
const GAME_CONFIG_KEY = 'sn_game_config';
const storage = createClientStorage({ prefix: 'sn_' });

export function loadPlayerName(): string | null {
    return storage.loadPlayerName();
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

export function saveGameCreator(gameId: string, info: GameCreatorInfo): void {
    try {
        sessionStorage.setItem(creatorKey(gameId), JSON.stringify(info));
    } catch (error) {
        logger.error('Error saving game creator:', error);
        throw error;
    }
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(creatorKey(gameId));
    if (!raw) return null;
    return JSON.parse(raw) as GameCreatorInfo;
}

export function saveGameConfiguration(config: SnakeGameConfiguration): void {
    try {
        localStorage.setItem(GAME_CONFIG_KEY, JSON.stringify(config));
    } catch (error) {
        logger.error('Error saving game config:', error);
        throw error;
    }
}

export function loadGameConfiguration(): SnakeGameConfiguration | null {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(GAME_CONFIG_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SnakeGameConfiguration;
}

/** Clears all per-tab seat records (WaitingRoomShell calls with no args). */
export function clearGameCreator(): void {
    if (typeof sessionStorage === 'undefined') return;
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (key?.startsWith(CREATOR_PREFIX)) {
            sessionStorage.removeItem(key);
        }
    }
}
