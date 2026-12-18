import { createClientStorage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerSlot, SpaceWarState } from '#lib/game/entities/gameTypes.js';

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
const LOCAL_CHECKPOINT_KEY = 'sw_local_checkpoint';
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

/** Browser-sim checkpoint so refresh can resume `playMode: local` matches. */
export function saveLocalGameCheckpoint(gameId: string, state: SpaceWarState): void {
    try {
        sessionStorage.setItem(LOCAL_CHECKPOINT_KEY, JSON.stringify({ gameId, state, savedAt: Date.now() }));
    } catch (error) {
        logger.error('Error saving local game checkpoint:', error);
    }
}

let checkpointIdleHandle: number | null = null;
let pendingCheckpoint: { gameId: string; state: SpaceWarState } | null = null;

/**
 * Coalesce checkpoint writes off the tick/render path (JSON.stringify + sessionStorage
 * on every few ticks can hitch the main thread).
 */
export function scheduleLocalGameCheckpoint(gameId: string, state: SpaceWarState): void {
    pendingCheckpoint = { gameId, state };
    if (checkpointIdleHandle !== null) return;

    const flush = () => {
        checkpointIdleHandle = null;
        const pending = pendingCheckpoint;
        pendingCheckpoint = null;
        if (!pending) return;
        saveLocalGameCheckpoint(pending.gameId, pending.state);
    };

    if (typeof requestIdleCallback === 'function') {
        checkpointIdleHandle = requestIdleCallback(flush, { timeout: 2000 }) as unknown as number;
    } else {
        checkpointIdleHandle = setTimeout(flush, 0) as unknown as number;
    }
}

export function loadLocalGameCheckpoint(gameId: string): SpaceWarState | null {
    try {
        const raw = sessionStorage.getItem(LOCAL_CHECKPOINT_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw) as { gameId: string; state: SpaceWarState };
        if (stored.gameId !== gameId || !stored.state) return null;
        return stored.state;
    } catch {
        return null;
    }
}

export function clearLocalGameCheckpoint(): void {
    try {
        sessionStorage.removeItem(LOCAL_CHECKPOINT_KEY);
    } catch {
        // ignore
    }
}
