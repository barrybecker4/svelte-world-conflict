import type { PendingGameConfiguration } from '$lib/game/types';

export interface WaitingRoomGameData {
    status: string;
    players: unknown[];
    pendingConfiguration?: PendingGameConfiguration;
}

export async function fetchWaitingRoomGame(gameId: string): Promise<WaitingRoomGameData> {
    const response = await fetch(`/api/game/${gameId}`);
    if (!response.ok) throw new Error('Failed to load game');
    const data = (await response.json()) as WaitingRoomGameData & { status: string };
    return data;
}

export interface StartGameResult {
    status?: string;
}

export async function startWaitingRoomGame(gameId: string): Promise<StartGameResult> {
    const response = await fetch(`/api/game/${gameId}/start`, { method: 'POST' });
    const result = (await response.json()) as StartGameResult & { error?: string };
    if (!response.ok) throw new Error(result.error ?? 'Failed to start game');
    return result;
}

export async function leaveWaitingRoomGame(
    gameId: string,
    playerId: string
): Promise<{ error?: string } | null> {
    const response = await fetch(`/api/game/${gameId}/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId })
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) return data;
    return null;
}
