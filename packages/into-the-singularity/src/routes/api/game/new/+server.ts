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
import { createInitialGameState, createInitialGameStateFromSlots } from '$lib/game/state/gameStateFactory';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import type {
    GameConfiguration,
    PlayerSetup,
    GameRecord,
    PlayerRecord,
    PlayerSlot,
    PendingGameConfiguration
} from '$lib/game/types';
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

/**
 * Create players from player slots
 */
function createPlayersFromSlots(
    playerSlots: PlayerSlot[],
    playerName: string,
    creatorPlayerId: string
): PlayerRecord[] {
    const players: PlayerRecord[] = [];
    let creatorAdded = false;

    for (const slot of playerSlots) {
        if (slot.type === 'Set') {
            const name = !creatorAdded ? playerName.trim() : slot.name || `Player ${slot.slotIndex + 1}`;
            players.push({
                playerId: !creatorAdded ? creatorPlayerId : generatePlayerId(),
                name,
                isAI: false,
                joinedAt: Date.now(),
                slotIndex: slot.slotIndex
            });
            if (!creatorAdded) {
                creatorAdded = true;
            }
        } else if (slot.type === 'AI') {
            players.push({
                playerId: generatePlayerId(),
                name: slot.name || `AI ${slot.slotIndex + 1}`,
                isAI: true,
                joinedAt: Date.now(),
                slotIndex: slot.slotIndex
            });
        }
    }

    return players;
}

/**
 * Create game state if game is active
 */
function createGameStateIfActive(
    gameStatus: 'PENDING' | 'ACTIVE',
    config: GameConfiguration,
    playerSlots: PlayerSlot[],
    players: PlayerRecord[],
    playerSetups: Map<number, PlayerSetup>,
    playerSetup: PlayerSetup,
    playerId: string
) {
    if (gameStatus !== 'ACTIVE') {
        return null;
    }

    // If there are multiple players (including AI), use createInitialGameStateFromSlots
    if (players.length > 1) {
        return createInitialGameStateFromSlots(
            config,
            playerSlots.filter(s => s.type !== 'Open'), // Only active slots
            players,
            playerSetups
        );
    } else {
        // Single player game - use simple initializer
        return createInitialGameState(config, playerSetup, playerId);
    }
}

/**
 * Create game record
 */
function createGameRecord(
    gameId: string,
    gameStatus: 'PENDING' | 'ACTIVE',
    players: PlayerRecord[],
    gameState: any,
    playerSlots: PlayerSlot[],
    config: GameConfiguration,
    gameType: 'MULTIPLAYER' | 'AI',
    playerSetups: Map<number, PlayerSetup>
): GameRecord {
    const pendingConfiguration: PendingGameConfiguration = {
        playerSlots,
        settings: config
    };

    return {
        gameId,
        status: gameStatus,
        players,
        gameState,
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        pendingConfiguration: gameStatus === 'PENDING' ? pendingConfiguration : undefined,
        gameType,
        playerSetups: gameStatus === 'PENDING' ? playerSetups : undefined
    };
}
