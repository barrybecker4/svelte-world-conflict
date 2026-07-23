import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { applyPawnReplace } from '$lib/game/logic/gameState';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import type { PieceType } from '$lib/game/types';
import { PROMOTABLE_PIECES } from '$lib/game/constants';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            pieceType?: PieceType;
        };

        if (!body.pieceType || !(PROMOTABLE_PIECES as readonly string[]).includes(body.pieceType)) {
            return json({ error: `pieceType must be one of: ${PROMOTABLE_PIECES.join(', ')}` }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not in progress' }, { status: 400 });

        const state = game.gameState;
        if (state.phase !== 'pawn_replace') {
            return json({ error: 'Not in pawn replacement phase' }, { status: 400 });
        }
        if (state.currentPlayer !== body.playerSlotIndex) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        const newState = applyPawnReplace(state, body.pieceType);
        if (newState === state) {
            return json({ error: 'Invalid piece choice' }, { status: 400 });
        }

        const updatedGame = {
            ...game,
            gameState: newState,
            currentPlayerSlot: newState.currentPlayer,
            lastMoveAt: Date.now(),
            status: newState.phase === 'completed' ? ('COMPLETED' as const) : game.status
        };

        await storage.saveGame(updatedGame);
        await WebSocketNotifications.gameUpdate(updatedGame);

        return json({ success: true, gameState: newState, status: updatedGame.status });
    } catch (error) {
        return handleApiError(error, 'pawn-replace');
    }
};
