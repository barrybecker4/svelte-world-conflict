/**
 * Join game route handler: validate, add player, optionally start game.
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { VersionConflictError } from '#lib/server/storage/versionConflict.js';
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
    if (preferredSlot !== undefined) {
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

function startGameIfReady(game: GameRecord): void {
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    const activeSlots = convertSlotsToActive(game.pendingConfiguration.playerSlots, game.players);
    const playerSetups = ensurePlayerSetups(game.players, game.playerSetups, activeSlots);
    initializeGameForStart(game, activeSlots, playerSetups);
}

export async function handleJoinGame(body: JoinGameBody, gameId: string, platform: App.Platform): Promise<Response> {
    if (body.slotIndex !== undefined && (!Number.isInteger(body.slotIndex) || body.slotIndex < 0)) {
        return json({ error: 'Invalid seat' }, { status: 400 });
    }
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
                    return { outcome: 'fail', error: validationError, statusCode: 409 };
                }
                return { outcome: 'fail', error: validationError, statusCode: 400 };
            }

            const expected = game.lastUpdateAt;
            const player = addPlayerToGame(game, body.playerName, body.playerSetup, slotIndex);
            const willAutoStart = shouldAutoStartGame(game);
            if (willAutoStart) startGameIfReady(game);
            try {
                await storage.saveGame(game, expected);
            } catch (error) {
                if (error instanceof VersionConflictError) return { outcome: 'retry', reason: 'version_conflict' };
                throw error;
            }
            await WebSocketNotifications.playerJoined(gameId, game);
            if (willAutoStart) {
                await tryStartGameRoom(game, platform);
                await WebSocketNotifications.gameStarted(gameId, game);
                await WebSocketNotifications.lobbyGameRemoved(gameId);
            } else {
                await WebSocketNotifications.lobbyGameUpdated(game);
            }
            await WebSocketNotifications.gameUpdate(game);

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
