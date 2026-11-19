import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications, wsNotifyEnv } from '#lib/server/websocket/WebSocketNotifier.js';
import { validatePlayerSetup } from '#lib/server/players/validatePlayerSetup.js';
import { applyJoinGameRequest, validateJoinGameRequest } from '#lib/server/players/joinGameRequest.js';
import { joinPendingGameWithRetry } from 'multiplayer-framework/shared';
import type { PlayerSetup } from '@dnd/game-core/types';

export type JoinGameBody = {
    playerSetup?: PlayerSetup;
    slotIndex?: number;
    claimId?: string;
};

type JoinResult = {
    slot: number;
    claimId: string;
    started: boolean;
    game: Awaited<ReturnType<GameStorage['getGame']>>;
};

export async function handleJoinGame(gameId: string, body: JoinGameBody, platform: App.Platform): Promise<Response> {
    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid || !setupValidation.setup) {
        return json({ error: setupValidation.error ?? 'Invalid character setup' }, { status: 400 });
    }

    const storage = GameStorage.create(platform);

    const joinOutcome = await joinPendingGameWithRetry<JoinResult>({
        gameId,
        attempt: async () => {
            const game = await storage.getGame(gameId);
            if (!game) {
                return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
            }

            const validated = validateJoinGameRequest(game, {
                playerSetup: setupValidation.setup!,
                slotIndex: body.slotIndex,
                claimId: body.claimId
            });
            if (!validated.ok) {
                if (validated.error.includes('taken') || validated.error.includes('full')) {
                    return { outcome: 'retry', reason: 'slot_taken' };
                }
                return { outcome: 'fail', error: validated.error, statusCode: validated.status };
            }

            const { started, slot, claimId } = applyJoinGameRequest(
                game,
                validated.slot,
                validated.claimId,
                validated.playerSetup
            );
            await GameStatsService.create(platform).recordLobbyUpdate(game);
            await storage.saveGame(game);

            const verified = await storage.getGame(gameId);
            const characterName = validated.playerSetup.characterName;
            const joined = verified?.players[slot]?.name === characterName;
            if (!verified || !joined) {
                return { outcome: 'retry', reason: 'stale_read' };
            }

            return {
                outcome: 'success',
                result: { slot, claimId, started, game: verified }
            };
        }
    });

    if (!joinOutcome.ok) {
        return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
    }

    const { slot, claimId, started, game } = joinOutcome.result;
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }

    const notifyEnv = wsNotifyEnv(platform);
    if (started) {
        await WebSocketNotifications.lobbyGameRemoved(game.gameId, notifyEnv);
        await WebSocketNotifications.gameStarted(game, notifyEnv);
    } else {
        await WebSocketNotifications.lobbyGameUpdated(game, notifyEnv);
    }
    await WebSocketNotifications.gameUpdate(game, notifyEnv);

    return json({
        playerSlotIndex: slot,
        claimId,
        player: game.players[slot],
        game,
        started
    });
}
