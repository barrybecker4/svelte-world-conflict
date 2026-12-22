import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { runEthicsCheckMutation } from '#lib/server/runEthicsCheckMutation.js';

export const POST: RequestHandler = async ({ request, platform, params }) => {
    const body = (await request.json()) as {
        playerSlotIndex?: number;
        dilemmaId?: string;
        answeringSlot?: number;
        embellishment?: string;
    };
    const actorSlot = body.playerSlotIndex;
    if (typeof actorSlot !== 'number') return json({ error: 'playerSlotIndex required' }, { status: 400 });
    if (!body.dilemmaId || typeof body.answeringSlot !== 'number') {
        return json({ error: 'dilemmaId and answeringSlot required' }, { status: 400 });
    }
    return runEthicsCheckMutation(platform, params.gameId, actorSlot, () => ({
        type: 'ASK',
        actorSlot,
        dilemmaId: body.dilemmaId!,
        answeringSlot: body.answeringSlot!,
        embellishment: body.embellishment
    }));
};
