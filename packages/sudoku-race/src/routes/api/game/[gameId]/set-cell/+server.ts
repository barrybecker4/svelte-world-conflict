import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/wire/redact';
import { applySetCell } from '$lib/game/play/setCell';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            row?: number;
            col?: number;
            value?: number;
        };

        const slot = body.playerSlotIndex;
        const row = body.row;
        const col = body.col;
        const value = body.value;

        if (
            typeof slot !== 'number' ||
            typeof row !== 'number' ||
            typeof col !== 'number' ||
            typeof value !== 'number'
        ) {
            return json({ error: 'playerSlotIndex, row, col, and value are required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const player = game.players.find(p => p.slotIndex === slot);
        if (!player?.name.trim()) {
            return json({ error: 'Invalid player slot' }, { status: 403 });
        }

        const now = Date.now();
        const result = applySetCell(game, slot, row, col, value, now);
        if (!result.ok) {
            return json(
                { ok: false, reason: result.reason, error: result.reason },
                { status: 400 }
            );
        }

        try {
            await storage.saveGame(game);
        } catch (e) {
            if (e instanceof VersionConflictError) {
                return json({ error: 'Version conflict — please retry' }, { status: 409 });
            }
            throw e;
        }

        if (result.gameEnded) {
            await GameStatsService.create(requirePlatform(platform)).recordGameCompleted(game);
        }

        await WebSocketNotifications.gameUpdate(game);

        return json({
            ok: true,
            gameEnded: result.gameEnded ?? false,
            game: redactGameForApi(game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'setting cell');
    }
};
