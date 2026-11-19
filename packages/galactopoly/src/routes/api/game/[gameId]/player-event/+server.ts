/**
 * Player event endpoint - called by WebSocket worker when a player disconnects (or reconnects).
 * When a human player disconnects during an active game, their token is removed from the board.
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerEventPayload } from 'multiplayer-framework/shared';
import { validateAndLoadGame, validatePlatform } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

/** Ignore transient WS drops during waiting-room → active-game handoff */
const GAME_START_DISCONNECT_GRACE_MS = 15_000;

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

        if (body?.type !== 'disconnect' && body?.type !== 'reconnect') {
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

        if (body.type === 'reconnect') {
            const disconnectedSlots = gameState.state.disconnectedPlayerSlots || [];
            if (!disconnectedSlots.includes(playerSlot)) {
                return json({ ok: true });
            }

            logger.info(`Player ${player.name} (slot ${playerSlot}) reconnected to game ${gameId}`);

            const { gameState: nextState } = await executeGameAction({
                gameId,
                game,
                gameState,
                gameStorage,
                platform,
                action: { type: 'playerReconnected', playerSlot }
            });

            return json({ ok: true, gameState: nextState });
        }

        const disconnectedSlots = gameState.state.disconnectedPlayerSlots || [];
        if (disconnectedSlots.includes(playerSlot)) {
            return json({ ok: true });
        }

        if (gameState.state.turnNumber === 1) {
            const timeSinceUpdate = Date.now() - (game.lastUpdateAt ?? 0);
            if (timeSinceUpdate < GAME_START_DISCONNECT_GRACE_MS) {
                logger.debug(
                    `Ignoring disconnect for ${player.name} during game-start grace period (${timeSinceUpdate}ms)`
                );
                return json({ ok: true });
            }
        }

        logger.info(`Player ${player.name} (slot ${playerSlot}) left game ${gameId}; token removed from board`);

        const { gameState: nextState } = await executeGameAction({
            gameId,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'playerDisconnected', playerSlot }
        });

        return json({ ok: true, gameState: nextState });
    } catch (error) {
        logger.error('Error processing player-event:', error);
        return json({ error: 'Failed to process player event' }, { status: 500 });
    }
};
