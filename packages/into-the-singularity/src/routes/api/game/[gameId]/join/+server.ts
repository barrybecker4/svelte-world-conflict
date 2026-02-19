/**
 * API route for joining an existing game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { generatePlayerId, validatePlayerSetup, handleApiError, requirePlatform } from '$lib/server/api-utils';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import type { PlayerSetup, GameRecord, PlayerRecord } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import type { PlayerLike } from 'multiplayer-framework/shared';
import { logger, validatePlayerNameNotDuplicate } from 'multiplayer-framework/shared';
import {
    convertSlotsToActive,
    ensurePlayerSetups,
    shouldAutoStartGame,
    initializeGameForStart
} from '$lib/server/game/gameStartHelpers';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const body = (await request.json()) as {
            playerName: string;
            playerSetup: PlayerSetup;
            slotIndex?: number;
        };

        const { playerName, playerSetup, slotIndex } = body;

        // Validate inputs
        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        if (slotIndex === undefined || slotIndex === null) {
            return json({ error: 'Slot index is required' }, { status: 400 });
        }

        const setupValidation = validatePlayerSetup(playerSetup);
        if (!setupValidation.valid) {
            return json({ error: setupValidation.error }, { status: 400 });
        }

        // Get game
        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // Validate join request
        validateJoinRequest(game, slotIndex, playerName);

        // Add player to game
        const player = addPlayerToGame(game, playerName, playerSetup, slotIndex);

        // Check if game should auto-start
        const shouldStart = shouldAutoStartGame(game);

        // Persist before starting the game loop.
        // startGameLoop reloads state from storage; if we start before saving the initialized
        // gameState we can hit "not found or has no game state" on the second browser join.
        if (shouldStart) {
            // Notify lobby clients while the game is still pending (pendingConfiguration exists)
            await WebSocketNotifications.playerJoined(gameId, game);
            await startGameIfReady(game, gameId, storage);
            await WebSocketNotifications.gameStarted(gameId, game);
        } else {
            await storage.saveGame(game);
            await WebSocketNotifications.playerJoined(gameId, game);
        }

        logger.info(
            `Player ${player.playerId} joined game ${gameId} in slot ${slotIndex}${shouldStart ? ' - game started' : ''}`
        );

        return json({
            gameId,
            playerId: player.playerId,
            playerSlotIndex: slotIndex,
            status: game.status
        });
    } catch (error) {
        return handleApiError(error, 'joining game', { gameId: params.gameId, platform });
    }
};

/**
 * Validate join request (throws on error)
 */
function validateJoinRequest(game: GameRecord, slotIndex: number, playerName: string): void {
    if (game.status !== 'PENDING') {
        throw new Error('Game is not accepting new players');
    }

    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    const slot = game.pendingConfiguration.playerSlots.find(s => s.slotIndex === slotIndex);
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

/**
 * Add player to game
 */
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

    // Store player setup for when game starts
    if (!game.playerSetups) {
        game.playerSetups = new Map();
    }
    game.playerSetups.set(slotIndex, playerSetup);

    // Add player to game
    game.players.push(player);

    return player;
}

/**
 * Start game if ready (fail fast on errors)
 */
async function startGameIfReady(game: GameRecord, gameId: string, storage: GameStorage): Promise<void> {
    if (!game.pendingConfiguration) {
        throw new Error('Game configuration not found');
    }

    // Convert slots to active
    const activeSlots = convertSlotsToActive(game.pendingConfiguration.playerSlots, game.players);

    // Ensure all players have setups (fail fast if missing)
    const playerSetups = ensurePlayerSetups(game.players, game.playerSetups, activeSlots);

    // Initialize game for start
    initializeGameForStart(game, activeSlots, playerSetups);

    // Save initialized state BEFORE starting the loop.
    // ACTIVE games are stored in the worker-backed store, so the loop can load consistently.
    await storage.saveGame(game);

    // Start game loop (fail fast)
    await startGameLoop(gameId, storage);
}
