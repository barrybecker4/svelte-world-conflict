/**
 * Load game page data: fetch game, parse response, load state when ACTIVE/COMPLETED.
 */

import { get } from 'svelte/store';
import { gameState, getCurrentGameId, initializeGameState } from '$lib/stores/gameState';
import { loadGameCreator } from '$lib/client/stores/clientStorage';
import type { GameStateData, PendingGameConfiguration, PlayerRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { validateGameId } from '$lib/utils/gameId';

export type GamePageData = {
    status: string;
    gameId?: string;
    players: PlayerRecord[];
    pendingConfiguration?: PendingGameConfiguration;
    [key: string]: unknown;
};

export type LoadGameResult = {
    error: string | null;
    gameData: GamePageData | null;
};

function getFetchErrorFromResponse(response: Response, body: unknown): string {
    const parsed = body as { error?: string };
    return parsed?.error ?? 'Failed to load game';
}

export function parseGameResponse(raw: Record<string, unknown>): GamePageData {
    const status = String(raw?.status ?? '');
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

async function fetchStateJson(gameId: string): Promise<{ gameState?: unknown } | null> {
    const stateUrl = `/api/game/${gameId}/state`;
    const response = await fetch(stateUrl);
    if (!response.ok) {
        return null;
    }
    const json = await response.json();
    return json as { gameState?: unknown };
}

async function loadGameStateIfNeeded(gameId: string): Promise<boolean> {
    if (isGameStateAlreadyLoaded(gameId)) {
        return true;
    }
    const stateJson = await fetchStateJson(gameId);
    if (!stateJson?.gameState) {
        return false;
    }
    const creator = loadGameCreator(gameId);
    const playerId = creator?.playerId ?? null;
    initializeGameState(stateJson.gameState as GameStateData, playerId, gameId);
    return true;
}

async function handleLoadResult(
    data: GamePageData,
    gameId: string
): Promise<LoadGameResult> {
    const status = data.status;
    if (status === 'PENDING') {
        return { error: null, gameData: data };
    }
    if (status === 'ACTIVE' || status === 'COMPLETED') {
        const loaded = await loadGameStateIfNeeded(gameId);
        if (!loaded) {
            return { error: 'Failed to load game state', gameData: null };
        }
        return { error: null, gameData: data };
    }
    logger.warn(`Unknown game status: ${data.status}`);
    return {
        error: `Unknown game status: ${data.status}. Expected PENDING, ACTIVE, or COMPLETED.`,
        gameData: null
    };
}

async function fetchGameAndParse(
    gameId: string
): Promise<{ error: string | null; gameData: GamePageData | null }> {
    const url = `/api/game/${gameId}`;
    const response = await fetch(url);
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const message = getFetchErrorFromResponse(response, body);
        return { error: message, gameData: null };
    }
    const raw = (await response.json()) as Record<string, unknown>;
    const gameData = parseGameResponse(raw);
    return { error: null, gameData };
}

export async function loadGamePage(gameId: string): Promise<LoadGameResult> {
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
        const data = result.gameData!;
        data.status = normalizeStatus(data.status);
        return handleLoadResult(data, gameId);
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load game';
        return { error: message, gameData: null };
    }
}
