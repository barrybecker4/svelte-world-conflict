import type { WaitingRoomGame, WaitingRoomLeaveResult } from './waitingRoomTypes';

async function parseJsonOrNull(response: Response): Promise<unknown | null> {
    if (response.status === 204) return null;
    const bodyText = await response.text();
    if (!bodyText) return null;
    return JSON.parse(bodyText) as unknown;
}

function readErrorMessage(payload: unknown, fallback: string): string {
    if (!payload || typeof payload !== 'object' || !('error' in payload)) return fallback;
    const error = payload.error;
    if (typeof error !== 'string' || !error) return fallback;
    return error;
}

export async function fetchWaitingRoomGame(gameId: string): Promise<WaitingRoomGame> {
    const response = await fetch(`/api/game/${gameId}`);
    const payload = await parseJsonOrNull(response);
    if (!response.ok) {
        throw new Error(readErrorMessage(payload, 'Failed to load game'));
    }

    return payload as WaitingRoomGame;
}

export async function startWaitingRoomGame(
    gameId: string
): Promise<{ status?: string }> {
    const response = await fetch(`/api/game/${gameId}/start`, { method: 'POST' });
    const payload = await parseJsonOrNull(response);
    if (!response.ok) {
        throw new Error(readErrorMessage(payload, 'Failed to start game'));
    }

    return (payload ?? {}) as { status?: string };
}

export async function leaveWaitingRoomGame(
    gameId: string,
    playerId: string
): Promise<WaitingRoomLeaveResult | null> {
    const response = await fetch(`/api/game/${gameId}/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId })
    });
    const payload = await parseJsonOrNull(response);
    if (response.ok) return null;
    if (!payload) return { error: 'Failed to leave game' };
    return payload as WaitingRoomLeaveResult;
}
