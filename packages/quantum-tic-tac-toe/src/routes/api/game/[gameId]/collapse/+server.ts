import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { applyCollapseChoice } from '$lib/game/logic';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { optionIndex?: number; playerSlotIndex?: number };
        const playerSlotIndex = body.playerSlotIndex ?? 0;
        const optionIndex = body.optionIndex;

        if (optionIndex !== 0 && optionIndex !== 1) {
            return json({ error: 'optionIndex must be 0 or 1' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.getGame(gameId);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not in progress' }, { status: 400 });
        }
        if (game.quantumState.phase !== 'collapse_choice') {
            return json({ error: 'No loop resolution is pending' }, { status: 400 });
        }
        if (game.quantumState.chooserSlot !== playerSlotIndex) {
            return json({ error: 'Only the resolver may choose how the loop settles' }, { status: 400 });
        }

        const newState = applyCollapseChoice(game.quantumState, optionIndex as 0 | 1);
        const updatedGame = {
            ...game,
            quantumState: newState,
            currentPlayerSlot: newState.currentPlayer,
            lastMoveAt: Date.now()
        };
        if (newState.winner !== null) {
            updatedGame.status = 'COMPLETED';
        }

        await storage.saveGame(updatedGame);
        await WebSocketNotifications.gameUpdate(updatedGame);

        return json({
            success: true,
            gameState: newState,
            status: updatedGame.status
        });
    } catch (error) {
        return handleApiError(error, 'collapse choice', { platform: requirePlatform(platform), gameId: params.gameId });
    }
};
