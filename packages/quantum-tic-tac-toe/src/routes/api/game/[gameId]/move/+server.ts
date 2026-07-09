import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { applySpookyMove, IllegalSpookyMoveError } from '$lib/game/logic';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { a?: number; b?: number; playerSlotIndex?: number };
        const playerSlotIndex = body.playerSlotIndex ?? 0;
        const a = body.a;
        const b = body.b;

        if (typeof a !== 'number' || typeof b !== 'number' || a < 0 || a > 8 || b < 0 || b > 8) {
            return json({ error: 'Invalid cells; need a and b in 0-8' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.getGame(gameId);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not in progress' }, { status: 400 });
        }
        if (game.quantumState.phase !== 'playing') {
            return json({ error: 'Finish the loop resolution before placing new links' }, { status: 400 });
        }
        if (game.quantumState.currentPlayer !== playerSlotIndex) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        const newState = applySpookyMove(game.quantumState, a, b);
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
        if (error instanceof IllegalSpookyMoveError) {
            return json({ error: error.message }, { status: 400 });
        }
        return handleApiError(error, 'spooky move', { platform: requirePlatform(platform), gameId: params.gameId });
    }
};
