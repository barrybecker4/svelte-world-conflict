import type { TankBattleState } from '$lib/game/entities/gameTypes';

export async function notifySharedWorker(
    workerUrl: string,
    gameId: string,
    type: string,
    payload: Record<string, unknown>
): Promise<void> {
    const response = await fetch(`${workerUrl}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            gameId,
            message: { type, ...payload }
        }),
        signal: AbortSignal.timeout(3000)
    });

    if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`Shared worker notify failed (${response.status}): ${text}`);
    }
}

export async function notifyGameUpdate(
    workerUrl: string,
    gameId: string,
    gameState: TankBattleState,
    lastUpdateAt: number
): Promise<void> {
    await notifySharedWorker(workerUrl, gameId, 'gameUpdate', {
        gameId,
        gameState,
        lastUpdateAt
    });
}

export async function notifyGameEnded(
    workerUrl: string,
    gameId: string,
    gameState: TankBattleState
): Promise<void> {
    await notifySharedWorker(workerUrl, gameId, 'gameEnded', { gameId, gameState });
}
