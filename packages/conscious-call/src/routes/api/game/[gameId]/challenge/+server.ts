import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { runCallMutation } from '#lib/server/runCallMutation.js';

export const POST: RequestHandler = async ({ request, platform, params }) => {
    const body = (await request.json()) as { playerSlotIndex?: number; reason?: string };
    const actorSlot = body.playerSlotIndex;
    if (typeof actorSlot !== 'number') return json({ error: 'playerSlotIndex required' }, { status: 400 });
    if (!body.reason?.trim()) return json({ error: 'reason required' }, { status: 400 });
    return runCallMutation(platform, params.gameId, actorSlot, () => ({
        type: 'CHALLENGE',
        actorSlot,
        reason: body.reason!
    }));
};
