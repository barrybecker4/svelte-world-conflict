import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { applyMove } from '$lib/game/logic/gameState';
import { legalMovesForPlayer } from '$lib/game/logic/moves';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { handleApiError } from '$lib/server/api-utils';
import type { NormalMove, CastleMove } from '$lib/game/logic';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            from?: [number, number];
            to?: [number, number];
            castle?: { side: 'kingside' | 'queenside' };
        };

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

        let move: NormalMove | CastleMove;

        if (body.castle) {
            // Castling move
            const { legalCastleMoves } = await import('$lib/game/logic/castling');
            const castleMoves = legalCastleMoves(state);
            const found = castleMoves.find(m => m.side === body.castle!.side);
            if (!found) return json({ error: 'That castling move is not legal' }, { status: 400 });
            move = found;
        } else {
            if (!body.from || !body.to) {
                return json({ error: 'Provide from and to coordinates' }, { status: 400 });
            }
            const [fr, fc] = body.from;
            const [tr, tc] = body.to;
            const legalMoves = legalMovesForPlayer(state);
            const found = legalMoves.find(
                m => m.type === 'move' && m.from[0] === fr && m.from[1] === fc && m.to[0] === tr && m.to[1] === tc
            );
            if (!found) return json({ error: 'That move is not legal' }, { status: 400 });
            move = found as NormalMove;
        }

        const newState = applyMove(state, move);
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
        return handleApiError(error, 'move');
    }
};
