import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { runEthicsCheckMutation } from '#lib/server/runEthicsCheckMutation.js';

export const POST: RequestHandler = async ({ request, platform, params }) => {
    const body = (await request.json()) as { playerSlotIndex?: number; dilemmaId?: string };
    const actorSlot = body.playerSlotIndex;
    if (typeof actorSlot !== 'number') return json({ error: 'playerSlotIndex required' }, { status: 400 });
    if (!body.dilemmaId) return json({ error: 'dilemmaId required' }, { status: 400 });
    return runEthicsCheckMutation(platform, params.gameId, actorSlot, () => ({
        type: 'GIVE_CARD',
        actorSlot,
        dilemmaId: body.dilemmaId!
    }));
};
