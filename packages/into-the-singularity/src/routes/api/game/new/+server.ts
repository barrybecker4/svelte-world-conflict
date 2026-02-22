/**
 * API route for creating a new game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import {
    generateGameId,
    generatePlayerId,
    validateGameConfig,
    validatePlayerSetup,
    handleApiError,
    requirePlatform,
    serializeGameStateForResponse
} from '$lib/server/api-utils';
import { getRandomAISetup } from '$lib/game/ai/aiSetup';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import {
    createGameRecord,
    createGameStateIfActive,
    createPlayersFromSlots
} from '$lib/server/game/newGameHelpers';
import type { GameConfiguration, PlayerSetup, PlayerSlot } from '$lib/game/types';
import type { PlayerLike } from 'multiplayer-framework/shared';
import { logger, findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { DEFAULT_MIN_PLAYERS } from '$lib/game/constants';
import { GameStatsService } from '$lib/server/storage/GameStatsService';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const body = (await request.json()) as {
            playerName: string;
            playerSetup: PlayerSetup;
            config: GameConfiguration;
            playerSlots: PlayerSlot[];
        };

        const { playerName, playerSetup, config, playerSlots } = body;

        // Validate inputs
        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        if (!playerSlots || playerSlots.length < DEFAULT_MIN_PLAYERS) {
            return json({ error: `At least ${DEFAULT_MIN_PLAYERS} players are required` }, { status: 400 });
        }

        const configValidation = validateGameConfig(config);
        if (!configValidation.valid) {
            return json({ error: configValidation.error }, { status: 400 });
        }

        const setupValidation = validatePlayerSetup(playerSetup);
        if (!setupValidation.valid) {
            return json({ error: setupValidation.error }, { status: 400 });
        }

        // Generate IDs
        const gameId = generateGameId();
        const playerId = generatePlayerId();

        // Determine game status based on open slots
        const hasOpenSlots = playerSlots.some(slot => slot.type === 'Open');
        const gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
        const gameType = hasOpenSlots ? 'MULTIPLAYER' : playerSlots.some(s => s.type === 'AI') ? 'AI' : 'MULTIPLAYER';

        // Create players from slots
        const players = createPlayersFromSlots(playerSlots, playerName, playerId);

        // Validate no duplicate player names in created players
        for (let i = 0; i < players.length; i++) {
            const duplicate = findDuplicatePlayerName(players[i].name, players.slice(0, i) as unknown as PlayerLike[]);
            if (duplicate) {
                return json({ error: `Duplicate player name: "${players[i].name}" is already taken` }, { status: 400 });
            }
        }

        // Store player setups for all players
        const playerSetups = new Map<number, PlayerSetup>();
        playerSetups.set(0, playerSetup); // Creator is always slot 0

        // Create setups for AI players (random industry, location, tier)
        for (const player of players) {
            if (player.isAI && player.slotIndex !== undefined && !playerSetups.has(player.slotIndex)) {
                const aiSlot = playerSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
                const companyName = player.name || aiSlot?.name || `AI Company ${player.slotIndex + 1}`;
                playerSetups.set(player.slotIndex, getRandomAISetup(companyName));
            }
        }

        // Create game state only if game is ACTIVE (no open slots)
        const gameState = createGameStateIfActive(
            gameStatus,
            config,
            playerSlots,
            players,
            playerSetups,
            playerSetup,
            playerId
        );

        // Sync companyId onto players (single-player path uses createInitialGameState which has no players ref)
        if (gameState && gameState.companies) {
            for (const company of gameState.companies.values()) {
                const player = players.find(p => p.playerId === company.founderId);
                if (player) player.companyId = company.id;
            }
        }

        // Create game record
        const gameRecord = createGameRecord(
            gameId,
            gameStatus,
            players,
            gameState,
            playerSlots,
            config,
            gameType,
            playerSetups
        );

        // Save game
        const storage = GameStorage.create(validPlatform);
        await storage.saveGame(gameRecord);

        // Notify lobby clients if game has open slots (PENDING status)
        if (gameRecord.status === 'PENDING') {
            const { WebSocketNotifications } = await import('$lib/server/websocket/WebSocketNotifications');
            try {
                await WebSocketNotifications.lobbyGameCreated(gameRecord);
            } catch (err) {
                logger.warn('Failed to notify lobby of new game:', err);
            }
        }

        // Record game started in statistics (best-effort)
        await GameStatsService.create(validPlatform).recordGameStarted();

        // Start game loop if game is active (fail fast)
        if (gameRecord.status === 'ACTIVE' && gameState) {
            await startGameLoop(gameId, storage);
        }

        logger.info(`Created game ${gameId} with player ${playerId}, status: ${gameStatus}`);

        return json({
            gameId,
            playerId,
            status: gameRecord.status,
            playerSlotIndex: 0,
            gameState: gameState ? serializeGameStateForResponse(gameState) : null,
            pendingConfiguration: gameStatus === 'PENDING' ? gameRecord.pendingConfiguration : undefined
        });
    } catch (error) {
        return handleApiError(error, 'creating game', { platform });
    }
};
