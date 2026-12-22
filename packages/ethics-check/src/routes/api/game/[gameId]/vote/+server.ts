import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { runEthicsCheckMutation } from '#lib/server/runEthicsCheckMutation.js';
import type { VerdictVote } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ request, platform, params }) => {
    const body = (await request.json()) as { playerSlotIndex?: number; vote?: VerdictVote };
    const actorSlot = body.playerSlotIndex;
    if (typeof actorSlot !== 'number') return json({ error: 'playerSlotIndex required' }, { status: 400 });
    if (body.vote !== 'SINCERE' && body.vote !== 'BLUFF') {
        return json({ error: 'vote required' }, { status: 400 });
    }
    return runEthicsCheckMutation(platform, params.gameId, actorSlot, () => ({
        type: 'VOTE',
        actorSlot,
        vote: body.vote!
    }));
};
