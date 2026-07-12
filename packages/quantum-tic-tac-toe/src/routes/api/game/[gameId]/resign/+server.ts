import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import type { QuantumTTTState } from '$lib/game/types';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };

        if (body.playerSlotIndex !== 0 && body.playerSlotIndex !== 1) {
            return json({ error: 'playerSlotIndex must be 0 or 1' }, { status: 400 });
        }
        const playerSlotIndex = body.playerSlotIndex;

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.getGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not in progress' }, { status: 400 });

        const winner = (playerSlotIndex === 0 ? 1 : 0) as 0 | 1;
        const newState: QuantumTTTState = {
            gameId: game.quantumState.gameId,
            cells: game.quantumState.cells,
            nextMoveId: game.quantumState.nextMoveId,
            currentPlayer: game.quantumState.currentPlayer,
            phase: 'completed',
            winner,
            outcomeDetail: null
        };

        const updatedGame = {
            ...game,
            quantumState: newState,
            currentPlayerSlot: newState.currentPlayer,
            lastMoveAt: Date.now(),
            status: 'COMPLETED' as const,
            endReason: 'RESIGNATION' as const
        };

        await storage.saveGame(updatedGame);
        await WebSocketNotifications.gameUpdate(updatedGame);

        return json({ success: true, gameState: newState, status: updatedGame.status });
    } catch (error) {
        return handleApiError(error, 'resign', { platform: requirePlatform(platform), gameId: params.gameId });
    }
};
