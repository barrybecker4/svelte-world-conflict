import type { Player } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import { createPlayer, startGame } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import {
    findFirstOpenConfiguredSlot,
    isPendingVersionConflict,
    logger,
    validatePlayerNameNotDuplicate,
    type JoinAttemptResult
} from 'multiplayer-framework/shared';

export type JoinResult = {
    player: Player;
    gameStarted: boolean;
    gameState?: unknown;
    canStart: boolean;
};

export async function attemptJoinPendingGame(
    gameId: string,
    playerName: string,
    gameStorage: GameStorage
): Promise<JoinAttemptResult<JoinResult>> {
    const gameRecord = await gameStorage.loadGame(gameId);

    if (!gameRecord) {
        return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
    }
    if (gameRecord.status !== 'PENDING') {
        return { outcome: 'fail', error: 'Game is not accepting new players', statusCode: 400 };
    }

    const nameValidation = validatePlayerNameNotDuplicate(
        playerName,
        gameRecord.players as { name: string }[]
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

    const player = createPlayer(playerName, slotIndex, false);
    let joinResult: Awaited<ReturnType<typeof gameStorage.addPlayerToGameFromRecord>>;
    try {
        joinResult = await gameStorage.addPlayerToGameFromRecord(gameRecord, player, slotIndex);
    } catch (error) {
        if (isPendingVersionConflict(error)) {
            return { outcome: 'retry', reason: 'version_conflict' };
        }
        throw error;
    }
    if (!joinResult.ok) {
        if (
            joinResult.error.toLowerCase().includes('taken') ||
            joinResult.error.toLowerCase().includes('open')
        ) {
            return { outcome: 'retry', reason: 'slot_taken' };
        }
        return { outcome: 'fail', error: joinResult.error, statusCode: 400 };
    }

    const savedPlayer =
        gameRecord.players.find(p => p.slotIndex === slotIndex && p.name === playerName) ?? player;

    const canStart = await gameStorage.canGameStart(gameId);
    await WebSocketNotifications.playerJoined(gameId, savedPlayer);

    if (canStart) {
        const startResult = await startGame(gameId, gameStorage);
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
        return {
            outcome: 'fail',
            error: 'Joined but failed to start the full game',
            statusCode: 400
        };
    }

    const updatedGame = await gameStorage.loadGame(gameId);
    if (updatedGame) {
        try {
            await WebSocketNotifications.lobbyGameUpdated(updatedGame);
        } catch (err) {
            logger.warn('Failed to notify lobby:', err);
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
