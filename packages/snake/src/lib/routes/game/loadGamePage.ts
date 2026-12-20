import { GameApiClient, type GetGameResponse } from '#lib/client/api/GameApiClient.js';
import type { PendingGameData, SnakeState } from '#lib/game/entities/gameTypes.js';
import type { SnakePlayMode } from '#lib/game/playMode.js';

export type LoadGamePageResult =
    | { kind: 'pending'; pending: PendingGameData }
    | { kind: 'ready'; gameState: SnakeState; playMode: SnakePlayMode }
    | { kind: 'error'; error: string };

function asPending(data: Extract<GetGameResponse, { status: 'PENDING' }>, gameId: string): PendingGameData {
    return {
        status: 'PENDING',
        gameId: data.gameId ?? gameId,
        roomCode: data.roomCode,
        players: data.players ?? [],
        pendingConfiguration: data.pendingConfiguration,
        createdAt: data.createdAt,
        rematchArrivedSlots: data.rematchArrivedSlots
    };
}

export function parseGetGameResponse(gameId: string, data: GetGameResponse): LoadGamePageResult {
    if ('error' in data && data.error) {
        return { kind: 'error', error: String(data.error) };
    }

    if (data.status === 'PENDING') {
        return { kind: 'pending', pending: asPending(data, gameId) };
    }

    if (data.status === 'ACTIVE' || data.status === 'COMPLETED') {
        if (!data.gameState) {
            return { kind: 'error', error: `Game ${data.status.toLowerCase()} but state is missing` };
        }
        return {
            kind: 'ready',
            gameState: data.gameState,
            playMode: data.playMode ?? 'room'
        };
    }

    return { kind: 'error', error: `Unknown game status: ${String((data as { status?: string }).status ?? '(empty)')}` };
}

export async function loadGamePage(gameId: string): Promise<LoadGamePageResult> {
    if (!gameId) {
        return { kind: 'error', error: 'Game ID required' };
    }

    try {
        const data = await GameApiClient.getGame(gameId);
        return parseGetGameResponse(gameId, data);
    } catch (err) {
        return {
            kind: 'error',
            error: err instanceof Error ? err.message : 'Failed to load game'
        };
    }
}
