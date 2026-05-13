import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { submitProposal } from '$lib/game/engine/transitions';
import { runEasyAiUntilIdle } from '$lib/game/engine/easyAi';
import { parseProposalKind } from '$lib/game/proposalPayload';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number; title?: string; kind?: unknown };
        if (typeof body.playerSlotIndex !== 'number' || typeof body.title !== 'string') {
            return json({ error: 'playerSlotIndex and title required' }, { status: 400 });
        }
        const kind = parseProposalKind(body.kind);
        if (!kind) {
            return json({ error: 'Invalid proposal kind' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        for (let attempt = 0; attempt < 6; attempt++) {
            const game = await storage.getGame(gameId);
            if (!game) {
                return json({ error: 'Game not found' }, { status: 404 });
            }
            const now = Date.now();
            const err = submitProposal(game, body.playerSlotIndex, body.title.trim() || 'Proposal', kind, now);
            if (err) {
                return json({ error: err }, { status: 400 });
            }
            runEasyAiUntilIdle(game, now);
            try {
                await storage.saveGame(game, game.lastUpdateAt);
            } catch (e) {
                if (e instanceof VersionConflictError && attempt < 5) continue;
                throw e;
            }
            WebSocketNotifications.gameUpdate(game).catch(() => {});
            return json({ game });
        }
        return json({ error: 'Too many concurrent updates' }, { status: 409 });
    } catch (error) {
        return handleApiError(error, 'submitting proposal');
    }
};
