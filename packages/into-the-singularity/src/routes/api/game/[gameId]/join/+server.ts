/**
 * API route for joining an existing game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { generatePlayerId, validatePlayerSetup, handleApiError } from '$lib/server/api-utils';
import { createCompany } from '$lib/game/companyInit';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import type { PlayerSetup, GameRecord, PlayerRecord } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const { gameId } = params;
        const body = await request.json() as {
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
        const storage = GameStorage.create(platform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not accepting new players' }, { status: 400 });
        }

        if (!game.pendingConfiguration) {
            return json({ error: 'Game configuration not found' }, { status: 400 });
        }

        // Validate slot
        const slot = game.pendingConfiguration.playerSlots.find(s => s.slotIndex === slotIndex);
        if (!slot) {
            return json({ error: 'Slot not found' }, { status: 400 });
        }

        if (slot.type !== 'Open') {
            return json({ error: 'Slot is not available for joining' }, { status: 400 });
        }

        // Check if slot is already taken
        const existingPlayer = game.players.find(p => p.slotIndex === slotIndex);
        if (existingPlayer) {
            return json({ error: 'Slot is already taken' }, { status: 400 });
        }

        // Generate player ID
        const playerId = generatePlayerId();

        // Create player record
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

        // Check if all open slots are filled
        const openSlots = game.pendingConfiguration.playerSlots.filter(s => s.type === 'Open');
        const filledOpenSlots = openSlots.filter(s => 
            game.players.some(p => p.slotIndex === s.slotIndex)
        );
        const shouldStart = filledOpenSlots.length === openSlots.length && game.players.length >= 2;

        // Save game
        await storage.saveGame(game);

        // Notify clients
        await WebSocketNotifications.playerJoined(gameId, game);

        logger.info(`Player ${playerId} joined game ${gameId} in slot ${slotIndex}`);

        return json({
            gameId,
            playerId,
            playerSlotIndex: slotIndex,
            status: game.status
        });
    } catch (error) {
        return handleApiError(error, 'joining game', { gameId: params.gameId, platform });
    }
};

