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
        const status = normalizeStatus(data.status);

        if (status === 'PENDING') {
            return { error: null, gameData: data };
        }
        if (status === 'ACTIVE' || status === 'COMPLETED') {
            await loadGameStateIfNeeded(gameId);
            return { error: null, gameData: data };
        }

        logger.warn(`Unknown game status: ${data.status}`);
        return {
            error: `Unknown game status: ${data.status}. Expected PENDING, ACTIVE, or COMPLETED.`,
            gameData: null
        };
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load game';
        return { error: message, gameData: null };
    }
}

async function fetchGameAndParse(
    gameId: string
): Promise<{ error: string | null; gameData: GamePageData | null }> {
    const url = `/api/game/${gameId}`;
    const response = await fetch(url);
    if (!response.ok) {
        const fallback = {} as { error?: string };
        const errorData = (await response.json().catch(() => fallback)) as { error?: string };
        const message = errorData.error ?? 'Failed to load game';
        return { error: message, gameData: null };
    }

    const raw = (await response.json()) as Record<string, unknown>;
    const gameData = parseGameResponse(raw);
    return { error: null, gameData };
}

function parseGameResponse(raw: Record<string, unknown>): GamePageData {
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

function normalizeStatus(status: string): string {
    return String(status ?? '').toUpperCase();
}

async function loadGameStateIfNeeded(gameId: string): Promise<void> {
    if (getCurrentGameId() === gameId && get(gameState)) {
        return;
    }

    const stateUrl = `/api/game/${gameId}/state`;
    const stateResponse = await fetch(stateUrl);
    if (!stateResponse.ok) {
        return;
    }

    const stateJson = await stateResponse.json();
    const stateData = stateJson as { gameState?: unknown };
    if (!stateData?.gameState) {
        return;
    }

    const creator = loadGameCreator(gameId);
    const playerId = creator?.playerId ?? null;
    initializeGameState(stateData.gameState as GameStateData, playerId, gameId);
}
