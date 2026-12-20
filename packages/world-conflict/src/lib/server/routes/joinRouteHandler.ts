import { json, type RequestEvent } from '@sveltejs/kit';
import { requirePlatform } from 'multiplayer-framework/server';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { createPlayer, handleApiError } from '#lib/server/api-utils.js';
import { GameState } from '#lib/game/state/GameState.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { validateAiDifficulty, defaultGameSettings } from '#lib/game/utils/gameConfigurationUtils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { restoreMissingSetSlotPlayers } from './pendingRoster';
import {
    logger,
    validatePlayerNameNotDuplicate,
    notifyLobbyRosterChange,
    type PlayerLike
} from 'multiplayer-framework/shared';

export interface JoinRequest {
    playerName?: string;
    preferredSlot?: number;
    slotIndex?: number;
}

export interface ValidationResult {
    valid: boolean;
    error?: string;
    statusCode?: number;
}

export function validateJoinRequest(
    gameId: string | undefined,
    playerName: string | undefined,
    game: GameRecord | null
): ValidationResult {
    if (!gameId || !playerName?.trim()) {
        return {
            valid: false,
            error: 'Game ID and player name are required',
            statusCode: 400
        };
    }

    if (!game) {
        return { valid: false, error: 'Game not found', statusCode: 404 };
    }

    if (game.status !== 'PENDING') {
        return {
            valid: false,
            error: 'Game has already started or ended',
            statusCode: 400
        };
    }

    // Also reserve names of configured 'Set' slots (the host), so a joiner cannot take the host's
    // name even if the host is momentarily missing from game.players.
    const reservedSlotNames = (game.pendingConfiguration?.playerSlots ?? [])
        .filter(slot => slot.type === 'Set')
        .map(slot => ({ name: slot.customName || slot.name || '' }))
        .filter(slot => slot.name.trim() !== '');
    const nameValidation = validatePlayerNameNotDuplicate(playerName, [
        ...(game.players as unknown as PlayerLike[]),
        ...reservedSlotNames
    ]);
    if (!nameValidation.valid) {
        return {
            valid: false,
            error: nameValidation.error,
            statusCode: 400
        };
    }

    return { valid: true };
}

export function findTargetSlot(
    game: GameRecord,
    preferredSlot: number | undefined
): { slotIndex: number } | { error: string; statusCode: number } {
    if (preferredSlot !== undefined) {
        const slot = game.pendingConfiguration?.playerSlots?.find(s => s.slotIndex === preferredSlot);

        if (!slot) {
            logger.debug(`Slot ${preferredSlot} not found in playerSlots`);
            return { error: 'Invalid slot', statusCode: 400 };
        }

        if (slot.type !== 'Open') {
            logger.debug(`Slot ${preferredSlot} is type ${slot.type}, not Open`);
            return { error: 'Slot is not available', statusCode: 400 };
        }

        if (game.players.some(p => p.slotIndex === preferredSlot)) {
            logger.debug(`Slot ${preferredSlot} already taken`);
            return { error: 'Slot already taken', statusCode: 400 };
        }

        logger.debug(`Assigning player to slot ${slot.slotIndex}`);
        return { slotIndex: slot.slotIndex };
    }

    if (game.pendingConfiguration?.playerSlots) {
        const playerSlots = game.pendingConfiguration.playerSlots;
        const openSlots = playerSlots.filter(slot => slot.type === 'Open').sort((a, b) => a.slotIndex - b.slotIndex);

        const availableSlot = openSlots.find(slot => !game.players.some(p => p.slotIndex === slot.slotIndex));

        if (!availableSlot) {
            return { error: 'No available slots', statusCode: 400 };
        }

        logger.debug(`Auto-assigning player to first open slot ${availableSlot.slotIndex}`);
        return { slotIndex: availableSlot.slotIndex };
    }

    if (game.players.length >= GAME_CONSTANTS.MAX_PLAYERS) {
        return { error: 'Game is full', statusCode: 400 };
    }

    return { slotIndex: game.players.length };
}

export function checkShouldAutoStart(game: GameRecord, updatedPlayers: GameRecord['players']): boolean {
    if (game.pendingConfiguration?.playerSlots) {
        const playerSlots = game.pendingConfiguration.playerSlots;
        const openSlots = playerSlots.filter(slot => slot?.type === 'Open');

        const unfilledOpenSlots = openSlots.filter(slot => {
            return !updatedPlayers.some(p => p.slotIndex === slot.slotIndex);
        });

        return unfilledOpenSlots.length === 0;
    }

    return updatedPlayers.length >= GAME_CONSTANTS.MAX_PLAYERS;
}

export function initializeGameForStart(
    gameId: string,
    game: GameRecord,
    updatedGame: GameRecord,
    updatedPlayers: GameRecord['players']
): void {
    const regions = game.worldConflictState?.regions || [];
    const moveTimeLimit =
        game.pendingConfiguration?.settings?.timeLimit ||
        game.worldConflictState?.moveTimeLimit ||
        GAME_CONSTANTS.STANDARD_HUMAN_TIME_LIMIT;
    const rawDifficulty =
        game.pendingConfiguration?.settings?.aiDifficulty ?? game.worldConflictState?.aiDifficulty ?? '';
    const aiDifficulty = validateAiDifficulty(rawDifficulty, defaultGameSettings.aiDifficulty);

    logger.debug(`Auto-starting game with ${updatedPlayers.length} players, timeLimit: ${moveTimeLimit}`);

    const gameState = GameState.createInitialState(
        gameId,
        updatedPlayers,
        regions,
        game.worldConflictState?.maxTurns,
        moveTimeLimit,
        aiDifficulty
    );

    const gameStateJSON = gameState.toJSON();
    updatedGame.worldConflictState = gameStateJSON;
    updatedGame.status = 'ACTIVE';
    updatedGame.players = gameStateJSON.players;
}

export async function handleWorldConflictJoin(event: Pick<RequestEvent, 'params' | 'request' | 'platform'>) {
    try {
        const gameId = event.params.gameId;
        const body = (await event.request.json()) as JoinRequest;
        const { playerName, preferredSlot, slotIndex } = body;
        if (slotIndex !== undefined && preferredSlot !== undefined && slotIndex !== preferredSlot) {
            return json({ error: 'Conflicting seat selections' }, { status: 400 });
        }

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        logger.debug(`Player "${playerName}" attempting to join game ${gameId}`);

        const gameStorage = GameStorage.create(requirePlatform(event.platform));
        const game = await gameStorage.getGame(gameId);

        const validation = validateJoinRequest(gameId, playerName, game);
        if (!validation.valid) {
            return json({ error: validation.error }, { status: validation.statusCode });
        }

        const slotResult = findTargetSlot(game!, slotIndex === undefined ? preferredSlot : slotIndex);
        if ('error' in slotResult) {
            return json({ error: slotResult.error }, { status: slotResult.statusCode });
        }

        const newPlayer = createPlayer(playerName!.trim(), slotResult.slotIndex, false);
        // Never build the roster (and possibly auto-start) without the host: if the Set-slot player
        // is missing from players, restore them rather than starting a game they are not seated in.
        const updatedPlayers = restoreMissingSetSlotPlayers(game!, [...game!.players, newPlayer]);

        const updatedGame: GameRecord = {
            ...game!,
            players: updatedPlayers,
            lastMoveAt: Date.now()
        };

        const shouldStart = checkShouldAutoStart(game!, updatedPlayers);
        if (shouldStart) {
            logger.info('All open slots filled - auto-starting game');
            initializeGameForStart(gameId!, game!, updatedGame, updatedPlayers);
        }

        await gameStorage.saveGame(updatedGame, game!.lastMoveAt);

        await WebSocketNotifications.playerJoined(gameId!, newPlayer, updatedGame);

        if (shouldStart) {
            await WebSocketNotifications.gameSnapshot(
                gameId!,
                updatedGame.worldConflictState!,
                updatedGame.worldConflictState?.actionSeq ?? 0
            );
            await notifyLobbyRosterChange({
                gameId: gameId!,
                gameState: updatedGame,
                started: true,
                gameNotifier: {
                    gameUpdate: () => WebSocketNotifications.gameUpdate(gameId!, updatedGame),
                    gameStarted: () => WebSocketNotifications.gameStarted(gameId!, updatedGame)
                },
                lobbyNotifier: WebSocketNotifications
            });
        } else {
            await notifyLobbyRosterChange({
                gameId: gameId!,
                gameState: updatedGame,
                started: false,
                gameNotifier: {
                    gameUpdate: () => WebSocketNotifications.gameUpdate(gameId!, updatedGame),
                    gameStarted: () => WebSocketNotifications.gameStarted(gameId!, updatedGame)
                },
                lobbyNotifier: WebSocketNotifications
            });
        }

        logger.info(`Player "${playerName}" joined game ${gameId}${shouldStart ? ' and game started' : ''}`);

        const playerToReturn = shouldStart
            ? updatedGame.players.find(p => p.slotIndex === newPlayer.slotIndex) || newPlayer
            : newPlayer;

        return json({
            success: true,
            player: playerToReturn,
            game: {
                ...updatedGame,
                playerCount: updatedGame.players.length
            },
            gameStarted: shouldStart
        });
    } catch (error) {
        if (error instanceof Error && error.name === 'RemoteVersionConflict') {
            return json({ error: 'The roster changed. Please check your seat and try again.' }, { status: 409 });
        }
        return handleApiError(error, 'joining game');
    }
}
