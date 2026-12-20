import { GameApiClient, type GetGameResponse } from '#lib/client/net/GameApiClient.js';
import type { PendingGameData, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontPlayMode } from '#lib/game/playMode.js';

export type LoadGamePageResult =
    | { kind: 'pending'; pending: PendingGameData }
    | {
          kind: 'ready';
          gameState: WarfrontState;
          playMode: WarfrontPlayMode;
          rematchGameId?: string;
      }
    | { kind: 'error'; error: string };

function asPending(data: GetGameResponse, gameId: string): PendingGameData {
    return {
        status: 'PENDING',
        gameId: data.gameId ?? gameId,
        roomCode: data.roomCode,
        players: (data.players ?? []) as PendingGameData['players'],
        pendingConfiguration: data.pendingConfiguration as PendingGameData['pendingConfiguration'],
        createdAt: data.createdAt as number | undefined,
        rematchArrivedSlots: data.rematchArrivedSlots
    };
}

export function parseGetGameResponse(gameId: string, data: GetGameResponse): LoadGamePageResult {
    const status = String(data.status ?? '').toUpperCase();

    if (status === 'PENDING') {
        return { kind: 'pending', pending: asPending(data, gameId) };
    }

    if (status === 'ACTIVE' || status === 'COMPLETED') {
        if (!data.gameState) {
            return { kind: 'error', error: `Game ${status.toLowerCase()} but state is missing` };
        }
        return {
            kind: 'ready',
            gameState: data.gameState,
            playMode: data.playMode ?? 'room',
            rematchGameId: data.rematchGameId
        };
    }

    if (data.error) {
        return { kind: 'error', error: String(data.error) };
    }

    return { kind: 'error', error: `Unknown game status: ${status || '(empty)'}` };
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
