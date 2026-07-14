import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/redact';
import { claimMatch } from '$lib/game/logic';
import type { GameRecord } from '$lib/game/types';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            cardIds?: string[];
        };
        const slot = body.playerSlotIndex;
        const cardIds = body.cardIds;

        if (typeof slot !== 'number' || slot < 0) {
            return json({ error: 'playerSlotIndex is required' }, { status: 400 });
        }
        if (!Array.isArray(cardIds) || cardIds.length !== 3) {
            return json({ error: 'cardIds must contain exactly three card ids' }, { status: 400 });
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        const game = await storage.getGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not active' }, { status: 400 });
        }

        const player = game.players.find(p => p.slotIndex === slot);
        if (!player?.name) {
            return json({ error: 'Invalid player slot' }, { status: 403 });
        }

        const expectedVersion = game.lastUpdateAt;
        const result = claimMatch(game, slot, cardIds);
        const completed = (game.status as GameRecord['status']) === 'COMPLETED';
        game.lastUpdateAt = Date.now();

        try {
            await storage.saveGame(game, expectedVersion);
        } catch (e) {
            if (e instanceof VersionConflictError) {
                return json({ error: e.message }, { status: 409 });
            }
            throw e;
        }

        await WebSocketNotifications.gameUpdate(game);
        if (completed) {
            await GameStatsService.create(plat).recordGameCompleted(game);
            await WebSocketNotifications.lobbyGameRemoved(gameId!);
        }

        return json({
            ok: result.ok,
            reason: result.reason,
            pointsDelta: result.pointsDelta,
            game: redactGameForApi(game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'claiming match');
    }
};
