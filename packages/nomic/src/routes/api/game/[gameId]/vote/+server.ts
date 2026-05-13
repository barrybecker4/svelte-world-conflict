import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { castVote } from '$lib/game/engine/transitions';
import { runEasyAiUntilIdle } from '$lib/game/engine/easyAi';
import type { VoteChoice } from '$lib/game/types';

function isVoteChoice(x: unknown): x is VoteChoice {
    return x === 'FOR' || x === 'AGAINST' || x === 'ABSTAIN';
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number; choice?: unknown };
        if (typeof body.playerSlotIndex !== 'number' || !isVoteChoice(body.choice)) {
            return json({ error: 'playerSlotIndex and choice (FOR|AGAINST|ABSTAIN) required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        for (let attempt = 0; attempt < 6; attempt++) {
            const game = await storage.getGame(gameId);
            if (!game) {
                return json({ error: 'Game not found' }, { status: 404 });
            }
            const now = Date.now();
            const err = castVote(game, body.playerSlotIndex, body.choice, now);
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
        return handleApiError(error, 'casting vote');
    }
};
