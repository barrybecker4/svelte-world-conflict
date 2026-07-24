import { createClientStorage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';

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

/** Per-tab seat identity so two local browsers/tabs do not overwrite each other. */
const creatorKey = (gameId: string) => `sn_creator:${gameId}`;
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
    }
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    try {
        const raw = sessionStorage.getItem(creatorKey(gameId));
        if (!raw) return null;
        return JSON.parse(raw) as GameCreatorInfo;
    } catch {
        return null;
    }
}

export function saveGameConfiguration(config: SnakeGameConfiguration): void {
    try {
        localStorage.setItem(GAME_CONFIG_KEY, JSON.stringify(config));
    } catch (error) {
        logger.error('Error saving game config:', error);
    }
}

export function loadGameConfiguration(): SnakeGameConfiguration | null {
    try {
        const raw = localStorage.getItem(GAME_CONFIG_KEY);
        return raw ? (JSON.parse(raw) as SnakeGameConfiguration) : null;
    } catch {
        return null;
    }
}

export function clearGameCreator(gameId?: string): void {
    try {
        if (gameId) {
            sessionStorage.removeItem(creatorKey(gameId));
            return;
        }
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
            const key = sessionStorage.key(i);
            if (key?.startsWith('sn_creator:')) {
                sessionStorage.removeItem(key);
            }
        }
    } catch {
        // ignore
    }
}
