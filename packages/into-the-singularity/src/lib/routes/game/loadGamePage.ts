/**
 * Load game page data: fetch game, parse response, load state when ACTIVE/COMPLETED.
 */

import { get } from 'svelte/store';
import { gameState, getCurrentGameId, initializeGameState } from '#lib/stores/gameState.js';
import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
import type { GameStateData, PendingGameConfiguration, PlayerRecord } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';
import { validateGameId } from '#lib/utils/gameId.js';

type BaseGamePageData = {
    gameId?: string;
    roomCode?: string;
    players: PlayerRecord[];
    [key: string]: unknown;
};

export type PendingGamePageData = BaseGamePageData & {
    status: 'PENDING';
    pendingConfiguration?: PendingGameConfiguration;
    rematchArrivedSlots?: number[];
    rematchGameId?: string;
};

export type ActiveOrCompletedGamePageData = BaseGamePageData & {
    status: 'ACTIVE' | 'COMPLETED';
    pendingConfiguration?: PendingGameConfiguration;
};

export type GamePageData = PendingGamePageData | ActiveOrCompletedGamePageData;

export type LoadGameResult = {
    error: string | null;
    gameData: GamePageData | null;
};

export type LoadGamePageOptions = {
    /** Load state with no player id (read-only / recap links). */
    spectate?: boolean;
};

function getFetchErrorFromResponse(response: Response, body: unknown): string {
    const parsed = body as { error?: string };
    return parsed?.error ?? 'Failed to load game';
}

function unknownGameStatusError(status: string): string {
    logger.warn(`Unknown game status: ${status}`);
    return `Unknown game status: ${status}. Expected PENDING, ACTIVE, or COMPLETED.`;
}

export function parseGameResponse(raw: Record<string, unknown>): GamePageData | null {
    const status = normalizeStatus(String(raw?.status ?? ''));
    if (status !== 'PENDING' && status !== 'ACTIVE' && status !== 'COMPLETED') {
        return null;
    }
    const players = Array.isArray(raw?.players) ? (raw.players as PlayerRecord[]) : [];
    const pendingConfiguration = raw.pendingConfiguration as PendingGameConfiguration | undefined;
    return {
        ...raw,
        status,
        players,
        pendingConfiguration
    };
}

export function normalizeStatus(status: string): string {
    return String(status ?? '').toUpperCase();
}

function isGameStateAlreadyLoaded(gameId: string): boolean {
    const currentId = getCurrentGameId();
    if (currentId !== gameId) {
        return false;
    }
    const state = get(gameState);
    return state != null;
}

type FetchedState = { gameState: unknown } | { error: string };

async function fetchStateJson(gameId: string): Promise<FetchedState> {
    const stateUrl = `/api/game/${gameId}/state`;
    const response = await fetch(stateUrl);
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const parsed = body as { error?: string };
        const msg = parsed?.error ?? `Failed to load game state (HTTP ${response.status})`;
        return { error: msg };
    }
    const json = (await response.json()) as { gameState?: unknown };
    if (json?.gameState === undefined) {
        return { error: 'Failed to load game state' };
    }
    return { gameState: json.gameState };
}

type StateHydrateResult = { ok: true } | { ok: false; error: string };

async function loadGameStateIfNeeded(gameId: string, options?: LoadGamePageOptions): Promise<StateHydrateResult> {
    if (isGameStateAlreadyLoaded(gameId)) {
        return { ok: true };
    }
    const stateResult = await fetchStateJson(gameId);
    if ('error' in stateResult) {
        return { ok: false, error: stateResult.error };
    }
    const creator = loadGameCreator(gameId);
    const playerId = options?.spectate ? null : (creator?.playerId ?? null);
    initializeGameState(stateResult.gameState as GameStateData, playerId, gameId);
    return { ok: true };
}

async function handleLoadResult(
    data: GamePageData,
    gameId: string,
    options?: LoadGamePageOptions
): Promise<LoadGameResult> {
    const status = data.status;
    if (status === 'PENDING') {
        return { error: null, gameData: data };
    }
    if (status === 'ACTIVE' || status === 'COMPLETED') {
        const loaded = await loadGameStateIfNeeded(gameId, options);
        if (!loaded.ok) {
            return { error: loaded.error, gameData: null };
        }
        return { error: null, gameData: data };
    }
    return {
        error: unknownGameStatusError(data.status),
        gameData: null
    };
}

async function fetchGameAndParse(gameId: string): Promise<{ error: string | null; gameData: GamePageData | null }> {
    const url = `/api/game/${gameId}`;
    const response = await fetch(url);
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const message = getFetchErrorFromResponse(response, body);
        return { error: message, gameData: null };
    }
    const raw = (await response.json()) as Record<string, unknown>;
    const gameData = parseGameResponse(raw);
    if (!gameData) {
        const status = String(raw?.status ?? '');
        return { error: unknownGameStatusError(status), gameData: null };
    }
    return { error: null, gameData };
}

export async function loadGamePage(gameId: string, options?: LoadGamePageOptions): Promise<LoadGameResult> {
    if (!validateGameId(gameId)) {
        const displayId = gameId ?? '(empty)';
        return {
            error: `Invalid game ID: ${displayId}. Game IDs for Into the Singularity should start with 'its-'`,
            gameData: null
        };
    }
    try {
        const result = await fetchGameAndParse(gameId);
        if (result.error) {
            return { error: result.error, gameData: null };
        }
        return handleLoadResult(result.gameData!, gameId, options);
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load game';
        return { error: message, gameData: null };
    }
}
