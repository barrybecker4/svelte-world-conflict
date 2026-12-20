import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameState } from '#lib/game/state/GameState.js';
import { Region } from '#lib/game/entities/Region.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { validateAiDifficulty, defaultGameSettings } from '#lib/game/utils/gameConfigurationUtils.js';
import { logger } from 'multiplayer-framework/shared';
import { requirePlatform } from 'multiplayer-framework/server';
import { fillRemainingSlotsWithAI } from '#lib/server/routes/pendingRoster.js';

/**
 * Start a pending multiplayer game
 * Forces the game to start even with open slots by filling them with AI players.
 * The host ('Set' slot) is always seated: if missing from players it is restored, never replaced.
 */
export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        const gameStorage = GameStorage.create(requirePlatform(platform));

        const game = await gameStorage.getGame(gameId);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not in pending state' }, { status: 400 });
        }

        // Get AI difficulty before filling slots (Nice, Rude, Mean, Evil); invalid/legacy values fall back to default
        const rawDifficulty =
            game.pendingConfiguration?.settings?.aiDifficulty ?? game.worldConflictState?.aiDifficulty ?? '';
        const aiDifficulty = validateAiDifficulty(rawDifficulty, defaultGameSettings.aiDifficulty);

        const updatedPlayers = fillRemainingSlotsWithAI(game, aiDifficulty);

        logger.info(
            `Starting game with ${updatedPlayers.length} players (${updatedPlayers.filter(p => !p.isAI).length} human)`
        );
        const regions = reconstructRegions(game.worldConflictState?.regions);

        // Get time limit from pending configuration or use default
        const moveTimeLimit =
            game.pendingConfiguration?.settings?.timeLimit ||
            game.worldConflictState?.moveTimeLimit ||
            GAME_CONSTANTS.STANDARD_HUMAN_TIME_LIMIT;

        // Initialize World Conflict game state with properly constructed regions
        const gameState = GameState.createInitialState(
            gameId,
            updatedPlayers,
            regions,
            game.worldConflictState?.maxTurns,
            moveTimeLimit,
            aiDifficulty
        );

        const gameStateJSON = gameState.toJSON();

        const updatedGame = {
            ...game,
            players: updatedPlayers,
            status: 'ACTIVE' as const,
            worldConflictState: gameStateJSON,
            lastMoveAt: Date.now()
        };

        await gameStorage.saveGame(updatedGame, game.lastMoveAt);

        // Notify clients that the game has started
        await WebSocketNotifications.gameStarted(gameId, updatedGame);
        await WebSocketNotifications.gameSnapshot(
            gameId,
            updatedGame.worldConflictState,
            updatedGame.worldConflictState.actionSeq ?? 0
        );
        await WebSocketNotifications.lobbyGameRemoved(gameId);
        await WebSocketNotifications.gameUpdate(gameId, updatedGame);

        // AI turns will be triggered by the client after it loads the initial state and connects to WebSocket
        // This ensures clients can see and animate the AI's moves properly

        return json({
            success: true,
            gameId: updatedGame.gameId,
            gameStatus: updatedGame.status,
            worldConflictState: updatedGame.worldConflictState,
            players: updatedGame.players
        });
    } catch (error) {
        return handleApiError(error, `starting game ${params.gameId}`);
    }
};

function reconstructRegions(regionData: any): Region[] {
    if (!regionData?.length) {
        return [];
    }
    return regionData.map((data: any) => new Region(data));
}
