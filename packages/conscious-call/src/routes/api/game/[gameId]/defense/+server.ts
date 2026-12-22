import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { runCallMutation } from '#lib/server/runCallMutation.js';

export const POST: RequestHandler = async ({ request, platform, params }) => {
    const body = (await request.json()) as { playerSlotIndex?: number; text?: string };
    const actorSlot = body.playerSlotIndex;
    if (typeof actorSlot !== 'number') return json({ error: 'playerSlotIndex required' }, { status: 400 });
    if (!body.text?.trim()) return json({ error: 'text required' }, { status: 400 });
    return runCallMutation(platform, params.gameId, actorSlot, () => ({
        type: 'DEFENSE',
        actorSlot,
        text: body.text!
    }));
};
