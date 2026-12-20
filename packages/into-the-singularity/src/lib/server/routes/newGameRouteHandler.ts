/**
 * New game route handler: validate, build state/record, save, notify, start loop.
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { generateGameId, generatePlayerId, serializeGameStateForResponse } from '#lib/server/api-utils.js';
import { tryStartGameRoom } from '#lib/server/game/room/gameRoomClient.js';
import {
    createGameRecord,
    createGameStateIfActive,
    createPlayersFromSlots
} from '#lib/server/game/lifecycle/newGameHelpers.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifications.js';
import type { GameState, GameRecord } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';
import { recordPlatformPlay } from 'multiplayer-framework/server';
import { normalizeGameConfiguration } from '#lib/game/state/normalizeGameConfiguration.js';
import { assignSimulationSeedToGameState } from '#lib/game/simulation/simulationRng.js';
import { fetchBtcAndGoldForDate } from '#lib/server/market/fetchInitialAssetPrices.js';
import {
    type NewGameBody,
    validateNewGameBody,
    computeGameStatusAndType,
    validateNoDuplicatePlayerNames,
    buildPlayerSetups,
    syncCompanyIdsOntoPlayers,
    normalizePlayerSlotsForCreate
} from './newGameRouteLogic';

export type { NewGameBody } from './newGameRouteLogic';

export async function handleCreateNewGame(
    body: NewGameBody,
    platform: App.Platform,
    creatorUserId: string | null = null
): Promise<Response> {
    const validationError = validateNewGameBody(body);
    if (validationError) {
        return validationError;
    }

    body.playerSlots = normalizePlayerSlotsForCreate(body.playerSlots);

    const gameId = generateGameId();
    const playerId = generatePlayerId();
    const { gameStatus, gameType } = computeGameStatusAndType(body.playerSlots);
    const players = createPlayersFromSlots(body.playerSlots, body.playerName, playerId);
    if (creatorUserId) {
        const human = players.find(p => !p.isAI);
        if (human) human.userId = creatorUserId;
    }

    const duplicateError = validateNoDuplicatePlayerNames(players);
    if (duplicateError) {
        return duplicateError;
    }

    body.config = normalizeGameConfiguration(body.config);

    const env = platform?.env as unknown as { FETCH_INITIAL_ASSET_PRICES?: string } | undefined;
    const fetchEnabled = env?.FETCH_INITIAL_ASSET_PRICES !== 'false';
    if (fetchEnabled) {
        const startDate =
            body.config.startDate instanceof Date ? body.config.startDate : new Date(body.config.startDate as string);
        const prices = await fetchBtcAndGoldForDate(startDate);
        if (prices) {
            if (prices.bitcoinPrice != null) {
                body.config.initialAssetPrices.bitcoinPrice = prices.bitcoinPrice;
            }
            if (prices.goldPerOz != null) {
                body.config.initialAssetPrices.goldPerOz = prices.goldPerOz;
            }
            logger.info(
                `[newGame] Initial asset prices:` +
                    ` btc=${body.config.initialAssetPrices.bitcoinPrice}` +
                    ` (source=${prices.bitcoinPrice != null ? 'api' : 'default'})` +
                    ` gold=${body.config.initialAssetPrices.goldPerOz}` +
                    ` (source=${prices.goldPerOz != null ? 'api' : 'default'})`
            );
        } else {
            logger.warn(
                `[newGame] Using default initial asset prices:` +
                    ` btc=${body.config.initialAssetPrices.bitcoinPrice}` +
                    ` gold=${body.config.initialAssetPrices.goldPerOz}`
            );
        }
    }

    const playerSetups = buildPlayerSetups(body.playerSlots, body.playerSetup, players);
    const gameState = createGameStateIfActive(
        gameStatus,
        body.config,
        body.playerSlots,
        players,
        playerSetups,
        body.playerSetup,
        playerId
    );

    syncCompanyIdsOntoPlayers(gameState, players);
    if (gameState) {
        assignSimulationSeedToGameState(gameState, gameId);
    }
    const gameRecord = createGameRecord(
        gameId,
        gameStatus,
        players,
        gameState,
        body.playerSlots,
        body.config,
        gameType,
        playerSetups
    );

    const storage = GameStorage.create(platform);
    await storage.saveGame(gameRecord);
    await notifyLobbyIfPending(gameRecord);
    await recordStats(platform, gameRecord);

    void recordPlatformPlay(platform.env?.AUTH_KV, creatorUserId, 'into-the-singularity', 'started');

    if (gameRecord.status === 'ACTIVE' && gameState) {
        await tryStartGameRoom(gameRecord, platform);
    }

    logger.info(`Created game ${gameId} with player ${playerId}, status: ${gameStatus}`);

    const serializedState = gameState ? serializeGameStateForResponse(gameState) : null;
    const pendingConfiguration = gameStatus === 'PENDING' ? gameRecord.pendingConfiguration : undefined;

    return json({
        gameId,
        playerId,
        status: gameRecord.status,
        roomCode: gameRecord.roomCode,
        playerSlotIndex: 0,
        gameState: serializedState,
        pendingConfiguration
    });
}

async function notifyLobbyIfPending(gameRecord: GameRecord): Promise<void> {
    if (gameRecord.status !== 'PENDING') {
        return;
    }
    await WebSocketNotifications.lobbyGameCreated(gameRecord);
}

async function recordStats(platform: App.Platform, gameRecord: GameRecord): Promise<void> {
    const statsService = GameStatsService.create(platform);
    await statsService.recordGameStarted(gameRecord);
}
