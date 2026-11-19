/**
 * Join game route handler: validate, add player, optionally start game.
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { generatePlayerId, validatePlayerSetup } from '#lib/server/api-utils.js';
import { tryStartGameRoom } from '#lib/server/game/room/gameRoomClient.js';
import type { PlayerSetup, GameRecord, PlayerRecord } from '#lib/game/types.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifications.js';
import type { PlayerLike } from 'multiplayer-framework/shared';
import {
    findFirstOpenConfiguredSlot,
    joinPendingGameWithRetry,
    logger,
    validatePlayerNameLength,
    validatePlayerNameNotDuplicate
} from 'multiplayer-framework/shared';
import {
    convertSlotsToActive,
    ensurePlayerSetups,
    shouldAutoStartGame,
    initializeGameForStart
} from '#lib/server/game/lifecycle/gameStartHelpers.js';

export type JoinGameBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    slotIndex?: number;
};

type JoinResult = {
    player: PlayerRecord;
    slotIndex: number;
    willAutoStart: boolean;
};

function resolveJoinSlot(game: GameRecord, preferredSlot?: number): number {
    if (preferredSlot !== undefined && preferredSlot !== null) {
        return preferredSlot;
    }
    const playersWithSlots = game.players.filter(
        (p): p is PlayerRecord & { slotIndex: number } => typeof p.slotIndex === 'number'
    );
    return findFirstOpenConfiguredSlot(game.pendingConfiguration, playersWithSlots);
}

function validateJoinRequest(game: GameRecord, slotIndex: number, playerName: string): string | null {
    if (game.status !== 'PENDING') {
        return 'Game is not accepting new players';
    }
    if (!game.pendingConfiguration) {
        return 'Game configuration not found';
    }

    const slots = game.pendingConfiguration.playerSlots;
    const slot = slots.find(s => s.slotIndex === slotIndex);
    if (!slot) {
        return 'Slot not found';
    }
    if (slot.type !== 'Open') {
        return 'Slot is not available for joining';
    }

    const existingPlayer = game.players.find(p => p.slotIndex === slotIndex);
    if (existingPlayer) {
        return 'Slot is already taken';
    }

    const nameValidation = validatePlayerNameNotDuplicate(playerName, game.players as unknown as PlayerLike[]);
    if (!nameValidation.valid) {
        return nameValidation.error ?? 'Invalid name';
    }

    return null;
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

export async function handleJoinGame(body: JoinGameBody, gameId: string, platform: App.Platform): Promise<Response> {
    const nameLength = validatePlayerNameLength(body.playerName ?? '');
    if (!nameLength.valid) {
        return json({ error: nameLength.error }, { status: 400 });
    }

    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid) {
        return json({ error: setupValidation.error }, { status: 400 });
    }

    const storage = GameStorage.create(platform);

    const joinOutcome = await joinPendingGameWithRetry<JoinResult>({
        gameId,
        attempt: async () => {
            const game = await storage.getGame(gameId);
            if (!game) {
                return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
            }

            const slotIndex = resolveJoinSlot(game, body.slotIndex);
            if (slotIndex < 0) {
                return { outcome: 'fail', error: 'Game is full', statusCode: 400 };
            }

            const validationError = validateJoinRequest(game, slotIndex, body.playerName);
            if (validationError) {
                if (validationError === 'Slot is already taken') {
                    return { outcome: 'retry', reason: 'slot_taken' };
                }
                return { outcome: 'fail', error: validationError, statusCode: 400 };
            }

            const player = addPlayerToGame(game, body.playerName, body.playerSetup, slotIndex);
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

            const verified = await storage.getGame(gameId);
            const joined = verified?.players.some(p => p.slotIndex === slotIndex && p.name === body.playerName.trim());
            if (!verified || !joined) {
                return { outcome: 'retry', reason: 'stale_read' };
            }

            return {
                outcome: 'success',
                result: { player, slotIndex, willAutoStart }
            };
        }
    });

    if (!joinOutcome.ok) {
        return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
    }

    const { player, slotIndex, willAutoStart } = joinOutcome.result;
    const startedSuffix = willAutoStart ? ' - game started' : '';
    logger.info(`Player ${player.playerId} joined game ${gameId} in slot ${slotIndex}${startedSuffix}`);

    return json({
        gameId,
        playerId: player.playerId,
        playerSlotIndex: slotIndex,
        status: willAutoStart ? 'ACTIVE' : 'PENDING'
    });
}
