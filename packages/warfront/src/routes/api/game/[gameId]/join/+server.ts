import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { attemptJoinPendingGame } from '$lib/server/joinPendingAttempt';
import { joinPendingGameWithRetry } from 'multiplayer-framework/shared';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerName?: string };
        const playerName = body.playerName?.trim();

        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));

        const joinOutcome = await joinPendingGameWithRetry({
            gameId: gameId!,
            attempt: () => attemptJoinPendingGame(gameId!, playerName, gameStorage)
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
        return handleApiError(error, 'joining game');
    }
};
