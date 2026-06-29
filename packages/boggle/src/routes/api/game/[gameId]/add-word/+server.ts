import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/redact';
import { isPlayingPhase } from '$lib/game/phases';
import { validateWordSubmission } from '$lib/game/pathValidation';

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

        const storage = GameStorage.create(platform!);

        for (let attempt = 0; attempt < 2; attempt++) {
            const game = await storage.getGame(gameId!);
            if (!game) {
                return json({ error: 'Game not found' }, { status: 404 });
            }
            if (!isPlayingPhase(game)) {
                return json({ error: 'Word entry is closed' }, { status: 400 });
            }
            if (Date.now() >= game.boggle.phaseEndsAt) {
                return json({ error: 'Time is up' }, { status: 400 });
            }

            const player = game.players.find(p => p.slotIndex === slot);
            if (!player?.name) {
                return json({ error: 'Invalid player slot' }, { status: 403 });
            }

            const key = String(slot);
            const existing = game.boggle.wordsBySlot[key] ?? [];
            const validation = validateWordSubmission(game.boggle.grid, word);
            if (!validation.ok) {
                return json({ ok: false, reason: validation.reason });
            }

            if (existing.some(w => w.toUpperCase() === validation.word)) {
                return json({ ok: false, reason: 'Already submitted' });
            }

            game.boggle.wordsBySlot[key] = [...existing, validation.word];

            try {
                await storage.saveGame(game, game.lastUpdateAt);
            } catch (e) {
                if (e instanceof VersionConflictError && attempt === 0) continue;
                if (e instanceof VersionConflictError) {
                    return json({ error: e.message }, { status: 409 });
                }
                throw e;
            }

            await WebSocketNotifications.gameUpdate(game);

            return json({
                ok: true,
                word: validation.word,
                game: redactGameForApi(game, slot)
            });
        }

        return json({ error: 'Game was modified by another request. Please retry.' }, { status: 409 });
    } catch (error) {
        return handleApiError(error, 'adding word');
    }
};
