import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import type { GameRecord, Player } from '$lib/game/types';
import {
    findFirstEmptyNamedSeat,
    joinPendingGameWithRetry,
    validatePlayerNameNotDuplicate,
    bumpPendingLastUpdateAt,
    isPendingVersionConflict,
    findPlayerSlotByName
} from 'multiplayer-framework/shared';
import type { PlayerLike } from 'multiplayer-framework/shared';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { redactGameForApi } from '$lib/game/redact';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/startFromLobby';

type JoinResult = {
    newPlayer: Player;
    updatedGame: GameRecord;
    joinSlot: number;
};

function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player {
    const newPlayer: Player = {
        slotIndex: joinSlot,
        name: playerName,
        color: PLAYER_COLORS[joinSlot] ?? PLAYER_COLORS[0]!,
        isAI: false
    };
    game.players = game.players.map((p) => (p.slotIndex === joinSlot ? newPlayer : p));
    if (isLobbyReadyToStart(game)) {
        activateGameFromLobby(game, Date.now());
    }
    return newPlayer;
}
export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerName?: string };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);

        const joinOutcome = await joinPendingGameWithRetry<JoinResult>({
            gameId: gameId!,
            maxAttempts: 10,
            attempt: async () => {
                const game = await storage.getLobbyGame(gameId!);
                if (!game) {
                    return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
                }
                if (game.status !== 'PENDING') {
                    if (game.status === 'ACTIVE') {
                        const existingSlot = findPlayerSlotByName(game.players, playerName);
                        if (existingSlot !== null) {
                            const joinedPlayer = game.players.find(
                                (p) => p.slotIndex === existingSlot && p.name === playerName
                            );
                            if (joinedPlayer) {
                                return {
                                    outcome: 'success',
                                    result: { newPlayer: joinedPlayer, updatedGame: game, joinSlot: existingSlot }
                                };
                            }
                        }
                    }
                    return { outcome: 'fail', error: 'Game has already started or ended', statusCode: 400 };
                }

                const validation = validatePlayerNameNotDuplicate(
                    playerName,
                    game.players.filter((p) => p.name) as unknown as PlayerLike[]
                );
                if (!validation.valid) {
                    return { outcome: 'fail', error: validation.error ?? 'Invalid name', statusCode: 400 };
                }

                const joinSlot = findFirstEmptyNamedSeat(game.players);
                if (joinSlot < 0) {
                    return { outcome: 'fail', error: 'Game is full', statusCode: 400 };
                }

                const seatPlayer = game.players.find((p) => p.slotIndex === joinSlot);
                if (seatPlayer?.name?.trim()) {
                    return { outcome: 'retry', reason: 'slot_taken' };
                }

                const versionAtLoad = game.lastUpdateAt;
                applyJoin(game, playerName, joinSlot);

                try {
                    bumpPendingLastUpdateAt(game);
                    await storage.saveGame(game, versionAtLoad);
                } catch (error) {
                    if (isPendingVersionConflict(error)) {
                        return { outcome: 'retry', reason: 'version_conflict' };
                    }
                    throw error;
                }

                const joinedPlayer = game.players.find((p) => p.slotIndex === joinSlot && p.name === playerName);
                if (!joinedPlayer) {
                    return { outcome: 'fail', error: 'Join failed', statusCode: 500 };
                }

                return {
                    outcome: 'success',
                    result: { newPlayer: joinedPlayer, updatedGame: game, joinSlot }
                };
            }
        });

        if (!joinOutcome.ok) {
            return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
        }

        const { newPlayer, updatedGame, joinSlot } = joinOutcome.result;
        await GameStatsService.create(platform!).recordPlayersSeen(updatedGame);

        await WebSocketNotifications.notifyLobbyRosterChange(
            updatedGame,
            updatedGame.status === 'ACTIVE'
        );

        return json({
            success: true,
            player: newPlayer,
            game:
                updatedGame.status === 'ACTIVE'
                    ? redactGameForApi(updatedGame, joinSlot)
                    : updatedGame
        });
    } catch (error) {
        return handleApiError(error, 'joining game');
    }
};
