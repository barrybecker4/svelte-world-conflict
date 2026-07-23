import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import type { Player } from '$lib/game/types';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };

        if (body.playerSlotIndex !== 0 && body.playerSlotIndex !== 1) {
            return json({ error: 'playerSlotIndex must be 0 or 1' }, { status: 400 });
        }
        const playerSlotIndex = body.playerSlotIndex as Player;

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not in progress' }, { status: 400 });

        const state = game.gameState;
        if (state.phase !== 'playing') {
            return json({ error: 'Not in playing phase' }, { status: 400 });
        }

        const newState = {
            ...state,
            phase: 'completed' as const,
            winner: (playerSlotIndex === 0 ? 1 : 0) as Player
        };
        const updatedGame = {
            ...game,
            gameState: newState,
            lastMoveAt: Date.now(),
            status: 'COMPLETED' as const
        };

        await storage.saveGame(updatedGame);
        await WebSocketNotifications.gameUpdate(updatedGame);

        return json({ success: true, gameState: newState, status: updatedGame.status });
    } catch (error) {
        return handleApiError(error, 'resign');
    }
};
