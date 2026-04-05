/**
 * New game route handler: validate, build state/record, save, notify, start loop.
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import {
    generateGameId,
    generatePlayerId,
    validateGameConfig,
    validatePlayerSetup,
    serializeGameStateForResponse
} from '$lib/server/api-utils';
import { getRandomAISetup } from '$lib/game/ai/aiSetup';
import { startGameLoop } from '$lib/server/game/loop/GameLoopService';
import { createGameRecord, createGameStateIfActive, createPlayersFromSlots } from '$lib/server/game/lifecycle/newGameHelpers';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import type { GameConfiguration, PlayerSetup, PlayerSlot, PlayerRecord, GameState, GameRecord } from '$lib/game/types';
import type { PlayerLike } from 'multiplayer-framework/shared';
import { logger, findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { DEFAULT_MIN_PLAYERS } from '$lib/game/constants';
import { normalizeGameConfiguration } from '$lib/game/state/normalizeGameConfiguration';
import { fetchBtcAndGoldForDate } from '$lib/server/market/fetchInitialAssetPrices';

export type NewGameBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    config: GameConfiguration;
    playerSlots: PlayerSlot[];
};

export async function handleCreateNewGame(body: NewGameBody, platform: App.Platform): Promise<Response> {
    const validationError = validateNewGameBody(body);
    if (validationError) {
        return validationError;
    }

    const gameId = generateGameId();
    const playerId = generatePlayerId();
    const { gameStatus, gameType } = computeGameStatusAndType(body.playerSlots);
    const players = createPlayersFromSlots(body.playerSlots, body.playerName, playerId);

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
            body.config.initialAssetPrices.bitcoinPrice = prices.bitcoinPrice;
            body.config.initialAssetPrices.goldPerOz = prices.goldPerOz;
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
    await startLoopIfActive(gameRecord, gameState, gameId, storage);

    logger.info(`Created game ${gameId} with player ${playerId}, status: ${gameStatus}`);

    const serializedState = gameState ? serializeGameStateForResponse(gameState) : null;
    const pendingConfiguration = gameStatus === 'PENDING' ? gameRecord.pendingConfiguration : undefined;

    return json({
        gameId,
        playerId,
        status: gameRecord.status,
        playerSlotIndex: 0,
        gameState: serializedState,
        pendingConfiguration
    });
}

function validateNewGameBody(body: NewGameBody): Response | null {
    if (!body.playerName?.trim()) {
        return json({ error: 'Player name is required' }, { status: 400 });
    }
    if (!body.playerSlots || body.playerSlots.length < DEFAULT_MIN_PLAYERS) {
        return json({ error: `At least ${DEFAULT_MIN_PLAYERS} players are required` }, { status: 400 });
    }
    const configValidation = validateGameConfig(body.config);
    if (!configValidation.valid) {
        return json({ error: configValidation.error }, { status: 400 });
    }
    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid) {
        return json({ error: setupValidation.error }, { status: 400 });
    }
    return null;
}

function computeGameStatusAndType(playerSlots: PlayerSlot[]): {
    gameStatus: 'PENDING' | 'ACTIVE';
    gameType: 'MULTIPLAYER' | 'AI';
} {
    const hasOpenSlots = playerSlots.some(slot => slot.type === 'Open');
    const gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
    const hasAi = playerSlots.some(s => s.type === 'AI');
    const gameType = hasOpenSlots ? 'MULTIPLAYER' : hasAi ? 'AI' : 'MULTIPLAYER';
    return { gameStatus, gameType };
}

function validateNoDuplicatePlayerNames(players: PlayerRecord[]): Response | null {
    for (let index = 0; index < players.length; index++) {
        const previous = players.slice(0, index) as unknown as PlayerLike[];
        const duplicate = findDuplicatePlayerName(players[index].name, previous);
        if (duplicate) {
            return json(
                {
                    error: `Duplicate player name: "${players[index].name}" is already taken`
                },
                { status: 400 }
            );
        }
    }
    return null;
}

function buildPlayerSetups(
    playerSlots: PlayerSlot[],
    creatorSetup: PlayerSetup,
    players: PlayerRecord[]
): Map<number, PlayerSetup> {
    const playerSetups = new Map<number, PlayerSetup>();
    playerSetups.set(0, creatorSetup);

    for (const player of players) {
        if (!player.isAI || player.slotIndex === undefined || playerSetups.has(player.slotIndex)) {
            continue;
        }
        const aiSlot = playerSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
        const baseName = aiSlot?.name ?? `AI Company ${player.slotIndex + 1}`;
        const companyName = player.name || baseName;
        playerSetups.set(player.slotIndex, getRandomAISetup(companyName, aiSlot?.difficulty ?? 'medium'));
    }
    return playerSetups;
}

function syncCompanyIdsOntoPlayers(gameState: GameState | null, players: PlayerRecord[]): void {
    if (!gameState?.companies) {
        return;
    }
    const companies = gameState.companies;
    for (const company of companies.values()) {
        const player = players.find(p => p.playerId === company.founderId);
        if (player) {
            player.companyId = company.id;
        }
    }
}

async function notifyLobbyIfPending(gameRecord: { status: string }): Promise<void> {
    if (gameRecord.status !== 'PENDING') {
        return;
    }
    try {
        await WebSocketNotifications.lobbyGameCreated(gameRecord as any);
    } catch (error) {
        logger.warn('Failed to notify lobby of new game:', error);
    }
}

async function recordStats(platform: App.Platform, gameRecord: GameRecord): Promise<void> {
    const statsService = GameStatsService.create(platform);
    await statsService.recordGameStarted(gameRecord);
}

async function startLoopIfActive(
    gameRecord: { status: string },
    gameState: GameState | null,
    gameId: string,
    storage: GameStorage
): Promise<void> {
    if (gameRecord.status !== 'ACTIVE' || !gameState) {
        return;
    }
    await startGameLoop(gameId, storage);
}
