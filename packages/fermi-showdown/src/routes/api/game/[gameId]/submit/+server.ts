import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/redact';
import { armAnsweringPhaseDeadline } from '$lib/game/phases';
import { requirePlatform } from 'multiplayer-framework/server';

function validPositive(n: unknown): n is number {
    return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            guess?: number;
            low?: number;
            high?: number;
            reasoning?: string;
        };

        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number' || slot < 0) {
            return json({ error: 'Invalid playerSlotIndex' }, { status: 400 });
        }

        if (!validPositive(body.guess) || !validPositive(body.low) || !validPositive(body.high)) {
            return json({ error: 'guess, low, and high must be finite numbers > 0' }, { status: 400 });
        }
        const { guess, low, high } = body;
        if (low > high) {
            return json({ error: 'low must be <= high' }, { status: 400 });
        }
        if (guess < low || guess > high) {
            return json({ error: 'guess must lie between low and high' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not active' }, { status: 400 });
        }
        if (game.fermi.phase !== 'ANSWERING') {
            return json({ error: 'Submissions are only accepted during the answering phase' }, { status: 400 });
        }

        const player = game.players.find(p => p.slotIndex === slot);
        if (!player?.name) {
            return json({ error: 'Invalid player slot' }, { status: 400 });
        }

        const reasoning = typeof body.reasoning === 'string' ? body.reasoning.trim().slice(0, 2000) : undefined;

        const now = Date.now();
        game.fermi.submissions[String(slot)] = {
            guess,
            low,
            high,
            reasoning: reasoning || undefined,
            submittedAt: now
        };
        armAnsweringPhaseDeadline(game, now);

        const expected = game.lastUpdateAt;
        await storage.saveGame(game, expected);
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game: redactGameForApi(game, slot) });
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json(
                {
                    error: error.message,
                    expectedLastUpdateAt: error.expectedLastUpdateAt,
                    actualLastUpdateAt: error.actualLastUpdateAt
                },
                { status: 409 }
            );
        }
        return handleApiError(error, 'submitting answer');
    }
};
