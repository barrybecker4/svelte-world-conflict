/**
 * Create a new Galactopoly game
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import type { PlayerSlot, GameSettings, GameRecord } from '$lib/game/entities/gameTypes';
import { createPlayerWithConfig } from '$lib/game/constants/playerConfigs';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { logger, findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { generateGameId } from '$lib/server/api-utils';

function createPlayer(name: string, slotIndex: number, isAI: boolean = false, difficulty?: 'easy' | 'medium' | 'hard') {
    return createPlayerWithConfig(name, slotIndex, isAI, difficulty);
}

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        if (!platform?.env?.GALACTOPOLY_KV) {
            return json(
                { error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.' },
                { status: 500 }
            );
        }

        const body = (await request.json()) as {
            playerName: string;
            playerSlots: PlayerSlot[];
            settings: GameSettings;
        };

        const { playerName, playerSlots, settings } = body;

        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        if (!playerSlots || playerSlots.length < GALACTOPOLY_CONSTANTS.MIN_PLAYERS) {
            return json({ error: `At least ${GALACTOPOLY_CONSTANTS.MIN_PLAYERS} players are required` }, { status: 400 });
        }

        const gameId = generateGameId();

        // Create players from slots
        const players = [];
        let creatorAdded = false;

        for (const slot of playerSlots) {
            if (slot.type === 'Set') {
                const name = !creatorAdded ? playerName.trim() : (slot.customName || slot.defaultName || `Player ${slot.slotIndex + 1}`);
                players.push(createPlayer(name, slot.slotIndex, false));
                if (!creatorAdded) {
                    creatorAdded = true;
                }
            } else if (slot.type === 'AI') {
                players.push(createPlayer(
                    slot.name || slot.defaultName || `AI ${slot.slotIndex + 1}`,
                    slot.slotIndex,
                    true,
                    slot.difficulty
                ));
            }
        }

        // Validate no duplicate player names in created players
        for (let i = 0; i < players.length; i++) {
            const duplicate = findDuplicatePlayerName(players[i].name, players.slice(0, i));
            if (duplicate) {
                return json(
                    { error: `Duplicate player name: "${players[i].name}" is already taken` },
                    { status: 400 }
                );
            }
        }

        // Determine game status
        const hasOpenSlots = playerSlots.some(slot => slot.type === 'Open');
        const gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
        const gameType = hasOpenSlots ? 'MULTIPLAYER' : (players.some(p => p.isAI) ? 'AI' : 'MULTIPLAYER');

        // Create game state if active
        let gameState;
        if (gameStatus === 'ACTIVE') {
            const state = GalactopolyGameStateFactory.createInitialState(gameId, playerSlots, settings);
            gameState = state.toJSON();
        }

        // Create game record
        const gameRecord: GameRecord = {
            gameId,
            status: gameStatus,
            players,
            gameState,
            createdAt: Date.now(),
            lastUpdateAt: Date.now(),
            gameType,
            pendingConfiguration:
                gameStatus === 'PENDING' && playerSlots.length > 0
                    ? {
                          playerSlots,
                          settings
                      }
                    : undefined
        };

        // Save game
        const gameStorage = GameStorage.create(platform);
        if (gameRecord.status === 'ACTIVE' && gameRecord.gameState) {
            await gameStorage.saveGameStrong(gameRecord);
            
            // Record game started stats
            try {
                const { GameStatsService } = await import('$lib/server/storage/GameStatsService');
                const statsService = GameStatsService.create(platform);
                await statsService.recordGameStarted();
            } catch (error) {
                logger.error('Error recording game started stats:', error);
            }
        } else {
            await gameStorage.saveGame(gameRecord);
        }

        // Notify lobby clients if game has open slots (PENDING status)
        if (gameRecord.status === 'PENDING') {
            const { WebSocketNotifications } = await import('$lib/server/websocket/WebSocketNotifier');
            WebSocketNotifications.lobbyGameCreated().catch(err => {
                logger.warn('Failed to notify lobby of new game:', err);
            });
        }

        // Find creator player
        const creatorPlayer = players.find(p => p.name === playerName.trim() && !p.isAI);

        if (!creatorPlayer) {
            throw new Error('Creator player not found');
        }

        return json({
            gameId: gameRecord.gameId,
            player: creatorPlayer,
            playerSlotIndex: creatorPlayer.slotIndex,
            gameState: gameState || null,
            message: `Game created successfully as ${gameStatus}`
        });
    } catch (error) {
        logger.error('Error creating Galactopoly game:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to create game' },
            { status: 500 }
        );
    }
};

