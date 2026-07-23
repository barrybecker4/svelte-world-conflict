import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { applyMove } from '$lib/game/logic';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { cell: number; playerSlotIndex?: number };
        const cell = body.cell;
        const playerSlotIndex = body.playerSlotIndex ?? 0;

        if (typeof cell !== 'number' || cell < 0 || cell > 8) {
            return json({ error: 'Invalid cell; must be 0-8' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not in progress' }, { status: 400 });
        }
        if (game.tttState.currentPlayer !== playerSlotIndex) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }
        if (game.tttState.board[cell] !== '') {
            return json({ error: 'Cell already taken' }, { status: 400 });
        }

        const newState = applyMove(game.tttState, cell);
        const updatedGame = {
            ...game,
            tttState: newState,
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
            gameState: updatedGame.tttState,
            status: updatedGame.status
        });
    } catch (error) {
        return handleApiError(error, 'placing move');
    }
};
