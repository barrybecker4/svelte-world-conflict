import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import type { GameRecord, Player } from '$lib/game/types';
import {
    findFirstEmptyNamedSeat,
    joinPendingGameWithRetry,
    validatePlayerNameNotDuplicate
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

function playerJoinedAtSlot(game: GameRecord, slotIndex: number, playerName: string): boolean {
    const player = game.players.find((p) => p.slotIndex === slotIndex);
    return player?.name === playerName;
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
            attempt: async () => {
                const game = await storage.getGame(gameId!);
                if (!game) {
                    return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
                }
                if (game.status !== 'PENDING') {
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

                const newPlayer = applyJoin(game, playerName, joinSlot);
                await storage.saveGame(game);

                const verified = await storage.getGame(gameId!);
                if (!verified || !playerJoinedAtSlot(verified, joinSlot, playerName)) {
                    return { outcome: 'retry', reason: 'stale_read' };
                }

                return {
                    outcome: 'success',
                    result: { newPlayer, updatedGame: verified, joinSlot }
                };
            }
        });

        if (!joinOutcome.ok) {
            return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
        }

        const { newPlayer, updatedGame, joinSlot } = joinOutcome.result;
        await GameStatsService.create(platform!).recordPlayersSeen(updatedGame);

        if (updatedGame.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(updatedGame);
            await WebSocketNotifications.gameUpdate(updatedGame);
            await WebSocketNotifications.lobbyGameRemoved(gameId!);
        } else {
            await WebSocketNotifications.lobbyGameUpdated(updatedGame);
        }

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
