import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { mutateAddWord } from '#lib/server/addWordMutation.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            word?: string;
        };
        const slot = body.playerSlotIndex;
        const word = (body.word ?? '').trim();

        if (typeof slot !== 'number' || slot < 0) {
            return json({ error: 'playerSlotIndex is required' }, { status: 400 });
        }
        if (!word) {
            return json({ error: 'word is required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateAddWord(storage, gameId!, slot, word);

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ ok: false, reason: outcome.reason });
        }

        // Do not block the add-word response on notify retries — word-count UI updates from
        // this JSON body for the submitter, and peers still receive the push asynchronously.
        void WebSocketNotifications.gameUpdate(outcome.game);

        return json({
            ok: true,
            word: outcome.data,
            game: redactGameForApi(outcome.game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'adding word');
    }
};
