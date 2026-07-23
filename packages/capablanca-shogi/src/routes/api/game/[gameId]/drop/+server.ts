import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { applyDrop } from '$lib/game/logic/gameState';
import { legalDropSquares } from '$lib/game/logic/drops';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import type { PieceType } from '$lib/game/types';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            pieceType?: PieceType;
            to?: [number, number];
        };

        if (!body.pieceType || !body.to) {
            return json({ error: 'Provide pieceType and to coordinates' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not in progress' }, { status: 400 });

        const state = game.gameState;
        if (state.phase !== 'playing') {
            return json({ error: 'Not in playing phase' }, { status: 400 });
        }
        if (state.currentPlayer !== body.playerSlotIndex) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        const [tr, tc] = body.to;
        const legal = legalDropSquares(state, body.pieceType);
        const isLegal = legal.some(([r, c]) => r === tr && c === tc);
        if (!isLegal) {
            return json({ error: 'That drop is not legal' }, { status: 400 });
        }

        const newState = applyDrop(state, { type: 'drop', pieceType: body.pieceType, to: [tr, tc] });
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
        return handleApiError(error, 'drop');
    }
};
