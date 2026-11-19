import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { GameState, type Player } from '#lib/game/state/GameState.js';
import { checkGameEnd } from '#lib/game/mechanics/endGameLogic.js';
import { logger } from 'multiplayer-framework/shared';
import { eliminateAndAdvanceTurn, getActiveSlots } from '#lib/server/utils/playerGameUtils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { removePlayerFromPendingGame, validatePendingLeaveIdentity } from '#lib/server/routes/pendingRoster.js';

interface QuitGameRequest {
    playerId: string;
    /** Name of the leaving player; when given, must match the seat (guards against stale identity). */
    playerName?: string;
    reason?: 'RESIGN' | 'DISCONNECT' | 'TIMEOUT';
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) {
            return json({ error: 'Missing gameId' }, { status: 400 });
        }

        const body = (await request.json()) as QuitGameRequest;
        const { playerId, playerName, reason = 'RESIGN' } = body;

        if (!playerId) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const playerSlotIndex = parseInt(playerId);
        const player = game.players.find(p => p.slotIndex === playerSlotIndex);

        if (!player) {
            return json({ error: 'Player not found in game' }, { status: 400 });
        }

        if (game.status === 'PENDING') {
            const identityError = validatePendingLeaveIdentity(player, playerName);
            if (identityError) {
                logger.warn(`Rejected leave for pending game ${gameId}: ${identityError}`);
                return json({ error: identityError }, { status: 409 });
            }
            return await quitFromPendingGame(gameId, game, playerSlotIndex, player, playerId, gameStorage);
        } else {
            return await quitFromActiveGame(gameId, game, player, gameStorage);
        }
    } catch (error) {
        logger.error('Error processing quit:', error);
        return json({ error: 'Failed to process quit' }, { status: 500 });
    }
};

async function quitFromPendingGame(
    gameId: string,
    game: GameRecord,
    playerSlotIndex: number,
    player: Player,
    playerId: string,
    gameStorage: GameStorage
) {
    if (game.players.length === 1) {
        await gameStorage.deleteGame(gameId);
        logger.info(`Deleted pending game ${gameId} - last player left`);

        await WebSocketNotifications.lobbyGameRemoved(gameId);

        return json({
            success: true,
            message: 'Game deleted - you were the last player',
            gameDeleted: true
        });
    } else {
        const updatedGame = removePlayerFromPendingGame(game, playerSlotIndex);

        await gameStorage.saveGame(updatedGame);
        logger.info(`Player ${player.name} left pending game ${gameId}`);

        await WebSocketNotifications.playerLeft(gameId, playerId, updatedGame);
        await WebSocketNotifications.lobbyGameUpdated(updatedGame);

        return json({
            success: true,
            message: `${player.name} left the game`,
            game: updatedGame
        });
    }
}

async function quitFromActiveGame(gameId: string, game: GameRecord, player: Player, gameStorage: GameStorage) {
    const playerSlotIndex = player.slotIndex;
    logger.info(`Player ${player.name} (slot ${playerSlotIndex}) resigned from active game ${gameId}`);

    let gameState = GameState.fromJSON(game.worldConflictState);

    // Eliminate the player and advance turn if needed
    gameState = eliminateAndAdvanceTurn(gameState, playerSlotIndex, player.name);

    const updatedStateData = gameState.toJSON();
    const activeSlots = getActiveSlots(game.players, updatedStateData);

    logger.debug(`After elimination - Active players remaining: ${activeSlots.length}`);

    const gameEndResult = checkGameEnd(updatedStateData, game.players);

    let updatedGame: GameRecord;
    let shouldEndGame = false;

    logger.debug(`Game end check: ended=${gameEndResult.isGameEnded}, winner=${gameEndResult.winner}`);

    if (gameEndResult.isGameEnded) {
        updatedGame = {
            ...game,
            status: 'COMPLETED' as const,
            worldConflictState: {
                ...updatedStateData,
                endResult: gameEndResult.winner
            },
            lastMoveAt: Date.now()
        };
        shouldEndGame = true;
        logger.info(`Game ${gameId} ended after resignation - winner: ${gameEndResult.winner}`);
    } else {
        updatedGame = {
            ...game,
            worldConflictState: updatedStateData,
            lastMoveAt: Date.now()
        };
        logger.debug(`Game continues with remaining active players`);
    }

    await gameStorage.saveGame(updatedGame);
    const state = updatedGame.worldConflictState;
    await WebSocketNotifications.gameSnapshot(gameId, state, state.actionSeq ?? 0);

    return json({
        success: true,
        message: `${player.name} resigned from the game`,
        game: updatedGame,
        gameEnded: shouldEndGame
    });
}
