/**
 * Join game route handler: validate, add player, optionally start game.
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { generatePlayerId, validatePlayerSetup } from '$lib/server/api-utils';
import { tryStartGameRoom } from '$lib/server/game/room/gameRoomClient';
import type { PlayerSetup, GameRecord, PlayerRecord } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import type { PlayerLike } from 'multiplayer-framework/shared';
import { logger, validatePlayerNameNotDuplicate } from 'multiplayer-framework/shared';
import {
    convertSlotsToActive,
    ensurePlayerSetups,
    shouldAutoStartGame,
    initializeGameForStart
} from '$lib/server/game/lifecycle/gameStartHelpers';

export type JoinGameBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    slotIndex?: number;
};

export async function handleJoinGame(body: JoinGameBody, gameId: string, platform: App.Platform): Promise<Response> {
    if (!body.playerName?.trim()) {
        return json({ error: 'Player name is required' }, { status: 400 });
    }
    if (body.slotIndex === undefined || body.slotIndex === null) {
        return json({ error: 'Slot index is required' }, { status: 400 });
    }

    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid) {
        return json({ error: setupValidation.error }, { status: 400 });
    }

    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }

    try {
        validateJoinRequest(game, body.slotIndex, body.playerName);
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid join request';
        return json({ error: message }, { status: 400 });
    }

    const player = addPlayerToGame(game, body.playerName, body.playerSetup, body.slotIndex);
    const willAutoStart = shouldAutoStartGame(game);

    if (willAutoStart) {
        await WebSocketNotifications.playerJoined(gameId, game);
        await startGameIfReady(game, gameId, storage, platform);
        await WebSocketNotifications.gameStarted(gameId, game);
        await WebSocketNotifications.lobbyGameRemoved(gameId);
    } else {
        await storage.saveGame(game);
        await WebSocketNotifications.playerJoined(gameId, game);
        await WebSocketNotifications.lobbyGameUpdated(game);
    }

    const startedSuffix = willAutoStart ? ' - game started' : '';
    logger.info(`Player ${player.playerId} joined game ${gameId} in slot ${body.slotIndex}${startedSuffix}`);

    return json({
        gameId,
        playerId: player.playerId,
        playerSlotIndex: body.slotIndex,
        status: game.status
    });
}

function validateJoinRequest(game: GameRecord, slotIndex: number, playerName: string): void {
    if (game.status !== 'PENDING') {
        throw new Error('Game is not accepting new players');
    }
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    const slots = game.pendingConfiguration.playerSlots;
    const slot = slots.find(s => s.slotIndex === slotIndex);
    if (!slot) {
        throw new Error('Slot not found');
    }
    if (slot.type !== 'Open') {
        throw new Error('Slot is not available for joining');
    }

    const existingPlayer = game.players.find(p => p.slotIndex === slotIndex);
    if (existingPlayer) {
        throw new Error('Slot is already taken');
    }

    const nameValidation = validatePlayerNameNotDuplicate(playerName, game.players as unknown as PlayerLike[]);
    if (!nameValidation.valid) {
        throw new Error(nameValidation.error);
    }
}

function addPlayerToGame(
    game: GameRecord,
    playerName: string,
    playerSetup: PlayerSetup,
    slotIndex: number
): PlayerRecord {
    const playerId = generatePlayerId();
    const player: PlayerRecord = {
        playerId,
        name: playerName.trim(),
        isAI: false,
        joinedAt: Date.now(),
        slotIndex
    };

    if (!game.playerSetups) {
        game.playerSetups = new Map();
    }
    game.playerSetups.set(slotIndex, playerSetup);
    game.players.push(player);
    return player;
}

async function startGameIfReady(
    game: GameRecord,
    gameId: string,
    storage: GameStorage,
    platform: App.Platform
): Promise<void> {
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    const activeSlots = convertSlotsToActive(game.pendingConfiguration.playerSlots, game.players);
    const playerSetups = ensurePlayerSetups(game.players, game.playerSetups, activeSlots);
    initializeGameForStart(game, activeSlots, playerSetups);
    await storage.saveGame(game);
    await tryStartGameRoom(game, platform);
}
