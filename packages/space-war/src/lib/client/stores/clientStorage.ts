import { createClientStorage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';

export interface GameCreatorInfo {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
}

export interface SpaceWarGameConfiguration {
    playerSlots?: PlayerSlot[];
    planetCount?: number;
    worldWidth?: number;
    worldHeight?: number;
    gravityMultiplier?: number;
    phaserRange?: number;
    shipMaxSpeed?: number;
    shipThrustAccel?: number;
    respawnDelaySec?: number;
    matchMinutes?: number;
    enableRenderInterpolation?: boolean;
}

const CREATOR_KEY = 'sw_creator';
const GAME_CONFIG_KEY = 'sw_game_config';
const storage = createClientStorage({ prefix: 'sw_' });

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
    }
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    try {
        const raw = localStorage.getItem(CREATOR_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw) as { gameId: string } & GameCreatorInfo;
        if (stored.gameId !== gameId) return null;
        const { gameId: _g, ...data } = stored;
        return data;
    } catch {
        return null;
    }
}

export function saveGameConfiguration(config: SpaceWarGameConfiguration): void {
    try {
        localStorage.setItem(GAME_CONFIG_KEY, JSON.stringify(config));
    } catch (error) {
        logger.error('Error saving game config:', error);
    }
}

export function loadGameConfiguration(): SpaceWarGameConfiguration | null {
    try {
        const raw = localStorage.getItem(GAME_CONFIG_KEY);
        return raw ? (JSON.parse(raw) as SpaceWarGameConfiguration) : null;
    } catch {
        return null;
    }
}

export function clearGameCreator(): void {
    try {
        localStorage.removeItem(CREATOR_KEY);
    } catch {
        // ignore
    }
}
