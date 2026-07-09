import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/redact';
import { applyValidate } from '$lib/game/actions';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
        };

        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex is required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.getGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (!game.sudoku.settings.allowValidation) {
            return json({ ok: false, reason: 'Validation is disabled' }, { status: 403 });
        }

        const player = game.players.find(p => p.slotIndex === slot);
        if (!player?.name.trim()) {
            return json({ error: 'Invalid player slot' }, { status: 403 });
        }

        const result = applyValidate(game, slot);
        if (!result.ok) {
            return json({ ok: false, reason: result.reason }, { status: 400 });
        }

        try {
            await storage.saveGame(game);
        } catch (e) {
            if (e instanceof VersionConflictError) {
                return json({ error: 'Version conflict — please retry' }, { status: 409 });
            }
            throw e;
        }

        await WebSocketNotifications.gameUpdate(game);

        return json({
            ok: true,
            game: redactGameForApi(game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'validating board');
    }
};
