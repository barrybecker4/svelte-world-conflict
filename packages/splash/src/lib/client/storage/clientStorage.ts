import { createClientStorage } from 'multiplayer-framework/shared';
import type { GameplaySettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import type { RenderMethod } from '#lib/game/constants/gameConstants.js';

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
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

function writeJson(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Quota / private mode — ignore; next session uses defaults.
    }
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

/** Persist match settings from a played game so the next configure screen reuses them. */
export function saveLastGameplaySettings(settings: GameplaySettings): void {
    const prev = loadGameConfiguration() ?? {};
    saveGameConfiguration({
        ...prev,
        matchMinutes: settings.matchMinutes,
        renderMethod: settings.renderMethod,
        powerRegenPerSec: settings.powerRegenPerSec,
        spawnSpeed: settings.spawnSpeed,
        viscosity: settings.viscosity,
        maxParticles: settings.maxParticles,
        gridN: settings.gridN
    });
}

export function clearGameCreator(): void {
    localStorage.removeItem(CREATOR_KEY);
}
