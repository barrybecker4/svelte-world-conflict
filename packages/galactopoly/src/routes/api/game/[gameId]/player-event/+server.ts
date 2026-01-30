/**
 * Player event endpoint - called by WebSocket worker when a player disconnects (or reconnects).
 * When a human player disconnects during an active game, their token is removed from the board.
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerEventPayload } from 'multiplayer-framework/shared';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, validatePlatform } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as PlayerEventPayload;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const platformError = validatePlatform(platform);
        if (platformError) {
            return platformError;
        }

        if (body?.type !== 'disconnect') {
            return json({ ok: true });
        }

        const playerId = body.playerId;
        if (playerId === undefined || playerId === null) {
            return json({ ok: true });
        }

        const validation = await validateAndLoadGame(gameId, platform, false, 0);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;

        if (game.status !== 'ACTIVE') {
            return json({ ok: true });
        }

        const playerSlot = parseInt(String(playerId), 10);
        if (Number.isNaN(playerSlot)) {
            return json({ ok: true });
        }

        const player = gameState.getPlayerBySlot(playerSlot);
        if (!player || player.isAI) {
            return json({ ok: true });
        }

        const disconnectedSlots = gameState.state.disconnectedPlayerSlots || [];
        if (disconnectedSlots.includes(playerSlot)) {
            return json({ ok: true });
        }

        gameState.state.disconnectedPlayerSlots = [...disconnectedSlots, playerSlot];
        logger.info(`Player ${player.name} (slot ${playerSlot}) left game ${gameId}; token removed from board`);

        if (gameState.currentPlayerSlot === playerSlot) {
            TurnManager.advanceTurn(gameState);
        }
        TurnManager.checkAndEndGameIfNeeded(gameState);

        await saveGameState(game, gameState, gameStorage, platform);
        await notifyGameUpdate(gameId, game.gameState, 'playerLeft');

        return json({ ok: true });
    } catch (error) {
        logger.error('Error processing player-event:', error);
        return json({ error: 'Failed to process player event' }, { status: 500 });
    }
};
