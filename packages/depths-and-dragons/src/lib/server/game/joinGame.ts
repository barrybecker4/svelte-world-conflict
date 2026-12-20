import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications, wsNotifyEnv } from '#lib/server/websocket/WebSocketNotifier.js';
import { validatePlayerSetup } from '#lib/server/players/validatePlayerSetup.js';
import { applyJoinGameRequest, validateJoinGameRequest } from '#lib/server/players/joinGameRequest.js';
import { joinPendingGameWithRetry } from 'multiplayer-framework/shared';
import type { PlayerSetup } from '@dnd/game-core/types';
import { VersionConflictError } from '../storage/gameStorageErrors';
import { lobbySnapshot, type LobbyRecord } from './pendingRoster';

export type JoinGameBody = {
    playerSetup?: PlayerSetup;
    slotIndex?: number;
    claimId?: string;
};

type JoinResult = {
    slot: number;
    claimId: string;
    started: boolean;
    game: LobbyRecord;
};

export async function handleJoinGame(gameId: string, body: JoinGameBody, platform: App.Platform, eligibleHostId?: string): Promise<Response> {
    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid || !setupValidation.setup) {
        return json({ error: setupValidation.error ?? 'Invalid character setup' }, { status: 400 });
    }

    const storage = GameStorage.create(platform);

    const joinOutcome = await joinPendingGameWithRetry<JoinResult>({
        gameId,
        attempt: async () => {
            const game: LobbyRecord | null = await storage.getGame(gameId);
            if (!game) {
                return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
            }

            const validated = validateJoinGameRequest(game, {
                playerSetup: setupValidation.setup!,
                slotIndex: body.slotIndex,
                claimId: body.claimId
            });
            if (!validated.ok) {
                return { outcome: 'fail', error: validated.error, statusCode: validated.status };
            }

            const expected = game.lastUpdateAt;
            const { started, slot, claimId } = applyJoinGameRequest(
                game,
                validated.slot,
                validated.claimId,
                validated.playerSetup
            );
            if (started) delete game.eligibleHostIds;
            else if (eligibleHostId) (game.eligibleHostIds ??= {})[slot] = eligibleHostId;
            try {
                await storage.saveGame(game, expected);
            } catch (error) {
                if (error instanceof VersionConflictError) return { outcome: 'retry', reason: 'version_conflict' };
                throw error;
            }
            await GameStatsService.create(platform).recordLobbyUpdate(game);

            return {
                outcome: 'success',
                result: { slot, claimId, started, game }
            };
        }
    });

    if (!joinOutcome.ok) {
        return json({ error: joinOutcome.error }, { status: joinOutcome.statusCode });
    }

    const { slot, claimId, started, game } = joinOutcome.result;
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
        game: lobbySnapshot(game),
        started
    });
}
