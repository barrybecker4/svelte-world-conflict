/**
 * API endpoint to join a pending game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { createPlayer, handleApiError, startGame } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import {
    findFirstOpenConfiguredSlot,
    joinPendingGameWithRetry,
    logger,
    validatePlayerNameNotDuplicate,
    isPendingVersionConflict,
    type PlayerLike
} from 'multiplayer-framework/shared';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { requirePlatform } from 'multiplayer-framework/server';

type JoinResult = {
    player: Player;
    gameStarted: boolean;
    gameState?: unknown;
    canStart: boolean;
};

export const POST: RequestHandler = async ({ params, request, platform, locals }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerName?: string };
        const playerName = body.playerName?.trim();

        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const joinerUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;

        const gameStorage = GameStorage.create(requirePlatform(platform));

        const joinOutcome = await joinPendingGameWithRetry<JoinResult>({
            gameId: gameId!,
            attempt: async () => {
                const gameRecord = await gameStorage.loadGame(gameId!);

                if (!gameRecord) {
                    return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
                }
                if (gameRecord.status !== 'PENDING') {
                    return { outcome: 'fail', error: 'Game is not accepting new players', statusCode: 400 };
                }

                const nameValidation = validatePlayerNameNotDuplicate(
                    playerName,
                    gameRecord.players as unknown as PlayerLike[]
                );
                if (!nameValidation.valid) {
                    return { outcome: 'fail', error: nameValidation.error ?? 'Invalid name', statusCode: 400 };
                }

                const slotIndex = findFirstOpenConfiguredSlot(gameRecord.pendingConfiguration, gameRecord.players);
                if (slotIndex < 0) {
                    return { outcome: 'fail', error: 'Game is full', statusCode: 400 };
                }

                const slot = gameRecord.pendingConfiguration?.playerSlots?.find(s => s.slotIndex === slotIndex);
                if (!slot || slot.type !== 'Open') {
                    return { outcome: 'retry', reason: 'slot_taken' };
                }
                if (gameRecord.players.some(p => p.slotIndex === slotIndex)) {
                    return { outcome: 'retry', reason: 'slot_taken' };
                }

                const player = createPlayer(playerName, slotIndex, false, undefined, undefined, joinerUserId);
                let success: boolean;
                try {
                    success = await gameStorage.addPlayerToGameFromRecord(gameRecord, player, slotIndex);
                } catch (error) {
                    if (isPendingVersionConflict(error)) {
                        return { outcome: 'retry', reason: 'version_conflict' };
                    }
                    throw error;
                }
                if (!success) {
                    return { outcome: 'retry', reason: 'slot_taken' };
                }

                const savedPlayer =
                    gameRecord.players.find(p => p.slotIndex === slotIndex && p.name === playerName) ?? player;

                const canStart = await gameStorage.canGameStart(gameId!);
                await WebSocketNotifications.playerJoined(gameId!, savedPlayer);

                if (canStart) {
                    logger.info(`All slots filled - auto-starting game ${gameId}`);
                    const startResult = await startGame(gameId!, gameStorage);
                    if (startResult.success) {
                        return {
                            outcome: 'success',
                            result: {
                                player: savedPlayer,
                                gameStarted: true,
                                gameState: startResult.gameState,
                                canStart: true
                            }
                        };
                    }
                }

                const updatedGame = await gameStorage.loadGame(gameId!);
                if (updatedGame) {
                    try {
                        await WebSocketNotifications.lobbyGameUpdated(updatedGame);
                    } catch (err) {
                        logger.warn('Failed to notify lobby of game update via WebSocket:', err);
                    }
                }

                return {
                    outcome: 'success',
                    result: {
                        player: savedPlayer,
                        gameStarted: false,
                        canStart
                    }
                };
            }
        });

        if (!joinOutcome.ok) {
            return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
        }

        const { player, gameStarted, gameState, canStart } = joinOutcome.result;

        if (gameStarted) {
            return json({
                success: true,
                player,
                gameStarted: true,
                gameState,
                message: `Joined and started game ${gameId}`
            });
        }

        return json({
            success: true,
            player,
            canStart,
            gameStarted: false,
            message: `Joined game ${gameId} at slot ${player.slotIndex}`
        });
    } catch (error) {
        return handleApiError(error, 'joining game', { platform });
    }
};
