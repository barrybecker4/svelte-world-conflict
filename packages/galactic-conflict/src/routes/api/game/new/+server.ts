/**
 * API endpoint to create a new Galactic Conflict game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { GalacticGameState } from '#lib/game/state/GalacticGameState.js';
import type { Player, PlayerSlot, GameSettings, AiDifficulty } from '#lib/game/entities/gameTypes.js';
import { generateGameId, createPlayer, handleApiError } from '#lib/server/api-utils.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import {
    isRegisteredOnlyDifficulty,
    normalizeAiDifficulty
} from '#lib/game/ai/aiDifficulty.js';
import { logger, findDuplicatePlayerName, type PlayerLike } from 'multiplayer-framework/shared';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { recordPlatformPlayForUsers, requirePlatform } from 'multiplayer-framework/server';

interface CreateGameRequest {
    playerName?: string;
    gameType?: string;
    playerSlots?: PlayerSlot[];
    settings?: Partial<GameSettings>;
}

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as CreateGameRequest;
        const { playerName, playerSlots = [], settings } = body;

        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const isRegistered = !!locals.user?.emailVerifiedAt;
        const creatorUserId = isRegistered ? locals.user!.id : null;

        const expertSlots = playerSlots.filter(
            slot => slot.type === 'AI' && isRegisteredOnlyDifficulty(normalizeAiDifficulty(slot.difficulty))
        );
        if (expertSlots.length > 0 && !isRegistered) {
            return json(
                {
                    error: 'Expert AI is available to registered players. Create a free account to unlock it.'
                },
                { status: 403 }
            );
        }

        // After validation, we know playerName is defined
        const gameRecord = createGameRecord(
            { ...body, playerName: playerName.trim() },
            creatorUserId
        );

        const plat = requirePlatform(platform);
        await saveGame(gameRecord, plat);

        const { GameStatsService } = await import('#lib/server/storage/GameStatsService.js');
        await GameStatsService.create(plat).recordGameStarted(gameRecord);

        void recordPlatformPlayForUsers(
            plat.env?.AUTH_KV,
            gameRecord.players.filter(p => !p.isAI).map(p => p.userId),
            'galactic-conflict',
            'started'
        );

        // Notify lobby clients if game has open slots (PENDING status)
        if (gameRecord.status === 'PENDING') {
            try {
                await WebSocketNotifications.lobbyGameCreated(gameRecord);
            } catch (err) {
                logger.warn('Failed to notify lobby of new game via WebSocket (game is cached and will appear):', err);
            }
        }

        const creatorPlayer = gameRecord.players.find(p => p.name === playerName.trim() && !p.isAI);

        if (!creatorPlayer) {
            throw new Error('Creator player not found in game record');
        }

        return json({
            gameId: gameRecord.gameId,
            roomCode: gameRecord.roomCode,
            status: gameRecord.status,
            player: creatorPlayer,
            playerSlotIndex: creatorPlayer.slotIndex,
            message: `Game created successfully as ${gameRecord.status}`
        });
    } catch (error) {
        return handleApiError(error, 'creating game', { platform });
    }
};

function createGameRecord(
    body: CreateGameRequest & { playerName: string },
    creatorUserId: string | null
): GameRecord {
    const { playerName, gameType = 'MULTIPLAYER', playerSlots = [], settings = {} } = body;

    const gameId = generateGameId();

    const gameSettings: GameSettings = {
        neutralPlanetCount: settings.neutralPlanetCount ?? GALACTIC_CONSTANTS.DEFAULT_NEUTRAL_PLANET_COUNT,
        armadaSpeed: settings.armadaSpeed ?? GALACTIC_CONSTANTS.DEFAULT_ARMADA_SPEED,
        gameDuration: settings.gameDuration ?? GALACTIC_CONSTANTS.DEFAULT_GAME_DURATION_MINUTES,
        stateBroadcastInterval:
            settings.stateBroadcastInterval ?? GALACTIC_CONSTANTS.DEFAULT_STATE_BROADCAST_INTERVAL_MS,
        aiDifficulty: settings.aiDifficulty,
        neutralShipsMin: settings.neutralShipsMin ?? GALACTIC_CONSTANTS.NEUTRAL_SHIPS_MIN,
        neutralShipsMultiplierMax:
            settings.neutralShipsMultiplierMax ?? GALACTIC_CONSTANTS.NEUTRAL_SHIPS_MULTIPLIER_MAX,
        productionRate: settings.productionRate ?? GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
    };

    const players: Player[] = [];
    const { hasOpenSlots, gameStatus, finalGameType } = determineGameAttributes(
        gameType,
        playerSlots,
        playerName,
        players,
        gameSettings.aiDifficulty,
        creatorUserId
    );

    for (let i = 0; i < players.length; i++) {
        const duplicate = findDuplicatePlayerName(
            players[i].name,
            players.slice(0, i) as unknown as PlayerLike[]
        );
        if (duplicate) {
            throw new Error(`Duplicate player name: "${players[i].name}" is already taken`);
        }
    }

    let gameState;
    if (gameStatus === 'ACTIVE') {
        const state = GalacticGameState.createInitialState(
            gameId,
            playerSlots.length > 0 ? playerSlots : createDefaultSlots(players),
            gameSettings,
            `seed-${gameId}`
        );
        gameState = state.toJSON();
    }

    return {
        gameId,
        status: gameStatus,
        players,
        gameState,
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: finalGameType,
        pendingConfiguration:
            gameStatus === 'PENDING'
                ? {
                      playerSlots: playerSlots.length > 0 ? playerSlots : createDefaultSlots(players, true),
                      settings: gameSettings
                  }
                : undefined
    };
}

function createDefaultSlots(players: Player[], includeOpenSlots: boolean = false): PlayerSlot[] {
    const slots: PlayerSlot[] = players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        personality: p.personality,
        difficulty: p.difficulty
    }));

    if (includeOpenSlots && slots.length < 2) {
        for (let i = slots.length; i < 2; i++) {
            slots.push({
                slotIndex: i,
                type: 'Open'
            });
        }
    }

    return slots;
}

function determineGameAttributes(
    gameType: string,
    playerSlots: PlayerSlot[],
    playerName: string,
    players: Player[],
    aiDifficulty?: string,
    creatorUserId: string | null = null
): { hasOpenSlots: boolean; gameStatus: 'PENDING' | 'ACTIVE'; finalGameType: 'MULTIPLAYER' | 'AI' } {
    let hasOpenSlots = false;
    let gameStatus: 'PENDING' | 'ACTIVE' = 'ACTIVE';
    let finalGameType: 'MULTIPLAYER' | 'AI' = 'AI';

    if (gameType === 'MULTIPLAYER') {
        if (playerSlots.length === 0) {
            const creatorPlayer = createPlayer(playerName.trim(), 0, false, undefined, undefined, creatorUserId);
            players.push(creatorPlayer);
            gameStatus = 'PENDING';
            finalGameType = 'MULTIPLAYER';
        } else {
            const activeSlots = playerSlots.filter(slot => slot.type !== 'Disabled' && slot.type !== 'Off');

            if (activeSlots.length < 2) {
                throw new Error('At least 2 players are required');
            }

            hasOpenSlots = activeSlots.some(slot => slot.type === 'Open');

            if (hasOpenSlots) {
                gameStatus = 'PENDING';
                finalGameType = 'MULTIPLAYER';
            } else {
                gameStatus = 'ACTIVE';
                finalGameType = activeSlots.some(slot => slot.type === 'AI') ? 'AI' : 'MULTIPLAYER';
            }

            let creatorAdded = false;
            for (const slot of activeSlots) {
                if (slot.type === 'Set') {
                    const name = !creatorAdded ? playerName.trim() : slot.name || `Player ${slot.slotIndex + 1}`;
                    const userId = !creatorAdded ? creatorUserId : null;
                    players.push(createPlayer(name, slot.slotIndex, false, undefined, undefined, userId));
                    if (!creatorAdded) {
                        creatorAdded = true;
                    }
                } else if (slot.type === 'AI') {
                    const difficulty = normalizeAiDifficulty(slot.difficulty || 'easy') as AiDifficulty;
                    players.push(
                        createPlayer(
                            slot.name || `AI ${slot.slotIndex + 1}`,
                            slot.slotIndex,
                            true,
                            aiDifficulty,
                            difficulty
                        )
                    );
                }
            }

            if (!creatorAdded && activeSlots.length > 0) {
                const firstSlot = activeSlots[0];
                players.push(
                    createPlayer(playerName.trim(), firstSlot.slotIndex, false, undefined, undefined, creatorUserId)
                );
            }
        }
    } else {
        const humanPlayer = createPlayer(playerName.trim(), 0, false, undefined, undefined, creatorUserId);
        const aiPlayer = createPlayer('AI Player', 1, true, aiDifficulty, 'easy');
        players.push(humanPlayer, aiPlayer);
        gameStatus = 'ACTIVE';
        finalGameType = 'AI';
    }

    return { hasOpenSlots, gameStatus, finalGameType };
}

async function saveGame(gameRecord: GameRecord, platform: App.Platform): Promise<void> {
    const gameStorage = GameStorage.create(platform);
    await gameStorage.saveGame(gameRecord);
    logger.info(
        `Created game: ${gameRecord.status} gameId: ${gameRecord.gameId} with ${gameRecord.players.length} players`
    );
}
