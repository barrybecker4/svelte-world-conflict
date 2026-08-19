import { createClientStorage } from 'multiplayer-framework/shared';
import type { PlayerSlot } from '$lib/game/entities/gameTypes';
import type { RenderMethod } from '$lib/game/constants/gameConstants';

export interface GameCreatorInfo {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
}

export interface SplashGameConfiguration {
    playerSlots?: PlayerSlot[];
    matchMinutes?: number;
    renderMethod?: RenderMethod;
    powerRegenPerSec?: number;
    spawnSpeed?: number;
    viscosity?: number;
    maxParticles?: number;
    gridN?: number;
}

const CREATOR_KEY = 'sp_creator';
const GAME_CONFIG_KEY = 'sp_game_config';
const storage = createClientStorage({ prefix: 'sp_' });

function readJson<T>(key: string): T | null {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
}

function writeJson(key: string, value: unknown): void {
    localStorage.setItem(key, JSON.stringify(value));
}

export function loadPlayerName(): string | null {
    return storage.loadPlayerName();
}

export function savePlayerName(name: string): void {
    storage.savePlayerName(name);
}

export function saveGameCreator(gameId: string, info: GameCreatorInfo): void {
    writeJson(CREATOR_KEY, { gameId, ...info });
}

export function loadGameCreator(gameId: string): GameCreatorInfo | null {
    const stored = readJson<{ gameId: string } & GameCreatorInfo>(CREATOR_KEY);
    if (!stored || stored.gameId !== gameId) return null;
    const { gameId: _g, ...data } = stored;
    return data;
}

export function saveGameConfiguration(config: SplashGameConfiguration): void {
    writeJson(GAME_CONFIG_KEY, config);
}

export function loadGameConfiguration(): SplashGameConfiguration | null {
    return readJson<SplashGameConfiguration>(GAME_CONFIG_KEY);
}

export function clearGameCreator(): void {
    localStorage.removeItem(CREATOR_KEY);
}
