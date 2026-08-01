import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { handleApiError, generateGameId } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/redact';
import { createRematchRecord, isSeatedPlayer } from '$lib/game/rematch';
import type { GameRecord } from '$lib/game/types';
import { parseRematchBody } from '$lib/server/requestBodies';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

type RematchData = { rematchGameId: string; created: boolean };

async function loadRematchOrNull(storage: GameStorage, rematchGameId: string): Promise<GameRecord | null> {
    return storage.loadGame(rematchGameId);
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const parsed = parseRematchBody(await request.json());
        if (!parsed.ok) {
            return json({ error: parsed.error }, { status: parsed.status });
        }
        const { playerSlotIndex: slot } = parsed.value;

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);

        const existing = await storage.loadGame(gameId!);
        if (!existing) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (existing.status !== 'COMPLETED') {
            return json({ error: 'Game is not completed' }, { status: 400 });
        }
        if (!isSeatedPlayer(existing, slot)) {
            return json({ error: 'Invalid player slot' }, { status: 403 });
        }

        if (existing.rematchGameId) {
            const rematch = await loadRematchOrNull(storage, existing.rematchGameId);
            if (rematch) {
                return json({
                    rematchGameId: rematch.gameId,
                    game: rematch.status === 'ACTIVE' ? redactGameForApi(rematch, slot) : rematch,
                    created: false
                });
            }
        }

        const newGameId = generateGameId();
        const candidate = createRematchRecord(existing, newGameId, Date.now());
        // Persist rematch before linking so concurrent clients can load it.
        await storage.saveGame(candidate);

        const outcome = await mutateGameRecordWithRetry<GameRecord, RematchData>({
            storage,
            gameId: gameId!,
            apply: game => {
                if (game.status !== 'COMPLETED') {
                    return { ok: false, status: 400, error: 'Game is not completed' };
                }
                if (!isSeatedPlayer(game, slot)) {
                    return { ok: false, status: 403, error: 'Invalid player slot' };
                }

                if (game.rematchGameId) {
                    return {
                        ok: true,
                        data: { rematchGameId: game.rematchGameId, created: false }
                    };
                }

                game.rematchGameId = newGameId;
                game.lastUpdateAt = Date.now();
                return { ok: true, data: { rematchGameId: newGameId, created: true } };
            }
        });

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ error: outcome.reason }, { status: 400 });
        }

        const rematchGameId = outcome.data.rematchGameId;
        const rematchGame = await loadRematchOrNull(storage, rematchGameId);
        if (!rematchGame) {
            return json({ error: 'Rematch game not found' }, { status: 404 });
        }

        if (outcome.data.created) {
            await GameStatsService.create(plat).recordGameStarted(rematchGame);
            if (rematchGame.status === 'PENDING') {
                await WebSocketNotifications.lobbyGameCreated(rematchGame);
            }
            if (rematchGame.status === 'ACTIVE') {
                await WebSocketNotifications.gameStarted(rematchGame);
                await WebSocketNotifications.gameUpdate(rematchGame);
            }
            await WebSocketNotifications.gameUpdate(outcome.game);
        }

        return json({
            rematchGameId: rematchGame.gameId,
            game: rematchGame.status === 'ACTIVE' ? redactGameForApi(rematchGame, slot) : rematchGame,
            created: outcome.data.created
        });
    } catch (error) {
        return handleApiError(error, 'creating rematch');
    }
};
