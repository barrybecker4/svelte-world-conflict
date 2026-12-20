import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { createGameRecord } from '#lib/server/gameCreation.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { logger } from 'multiplayer-framework/shared';
import { recordPlatformPlay, requirePlatform } from 'multiplayer-framework/server';

/**
 * Create a new game
 */
export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            [key: string]: any;
        };
        const { playerName } = body;
        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;

        const gameRecord = createGameRecord(body, requirePlatform(platform));
        if (creatorUserId) {
            const human = gameRecord.players.find(p => !p.isAI);
            if (human) human.userId = creatorUserId;
        }
        await save(gameRecord, requirePlatform(platform));
        void recordPlatformPlay(
            requirePlatform(platform).env?.AUTH_KV,
            creatorUserId,
            'world-conflict',
            'started'
        );

        // Must await on Cloudflare Pages — fire-and-forget is dropped after the response.
        if (gameRecord.status === 'PENDING') {
            const { WebSocketNotifications } = await import('#lib/server/websocket/WebSocketNotifier.js');
            try {
                await WebSocketNotifications.lobbyGameCreated(gameRecord);
            } catch (err) {
                logger.warn('Failed to notify lobby of new game:', err);
            }
        }

        const creatorPlayer = gameRecord.players.find(p => p.name === (playerName?.trim() || '') && !p.isAI);
        if (!creatorPlayer) {
            throw new Error('Creator player not found in game record');
        }

        return json(buildNewGameResponse(gameRecord, creatorPlayer));
    } catch (error) {
        return handleApiError(error, 'creating game', { platform });
    }
};

function buildNewGameResponse(
    gameRecord: GameRecord,
    creatorPlayer: { slotIndex: number; name: string; color: string; isAI: boolean }
): Record<string, unknown> {
    const gameState: Record<string, unknown> = {};
    if (gameRecord.worldConflictState) {
        const wcs = gameRecord.worldConflictState as unknown as Record<string, unknown>;
        gameState.gameId = wcs.gameId || gameRecord.gameId;
        gameState.rngSeed = wcs.rngSeed;
        gameState.rngState = wcs.rngState;
        gameState.turnNumber = wcs.turnNumber;
        gameState.currentPlayerSlot = wcs.currentPlayerSlot;
        gameState.maxTurns = wcs.maxTurns;
        gameState.gamePhase = wcs.gamePhase;
        gameState._hasFullState = true;
    } else {
        gameState.gameId = gameRecord.gameId;
        gameState.rngSeed = `${gameRecord.gameId}-${Date.now()}`;
        gameState._hasFullState = false;
    }
    if (!gameState.rngSeed) {
        gameState.rngSeed = `${gameRecord.gameId}-${Date.now()}`;
    }
    const safeGameState = JSON.parse(JSON.stringify(gameState));
    const responseData: Record<string, unknown> = {
        gameId: gameRecord.gameId,
        roomCode: gameRecord.roomCode,
        status: gameRecord.status,
        player: {
            slotIndex: creatorPlayer.slotIndex,
            name: creatorPlayer.name,
            color: creatorPlayer.color,
            isAI: creatorPlayer.isAI
        },
        playerSlotIndex: creatorPlayer.slotIndex,
        gameState: safeGameState,
        message: `Game created successfully as ${gameRecord.status}`,
        _apiVersion: 'v2-with-gameState'
    };
    if (!responseData.gameState) {
        responseData.gameState = {
            gameId: gameRecord.gameId,
            rngSeed: `${gameRecord.gameId}-${Date.now()}`
        };
    }
    return responseData;
}

async function save(gameRecord: GameRecord, platform: App.Platform): Promise<void> {
    const gameStorage = GameStorage.create(requirePlatform(platform));
    await gameStorage.saveGame(gameRecord);
    logger.info(
        `Created game: ${gameRecord.status} gameId: ${gameRecord.gameId} with ${gameRecord.players.length} players`
    );

    // Record game started in statistics
    const statsService = GameStatsService.create(requirePlatform(platform));
    await statsService.recordGameStarted();
}
