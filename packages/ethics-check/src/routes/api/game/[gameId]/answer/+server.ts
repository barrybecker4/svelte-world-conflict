import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { runEthicsCheckMutation } from '#lib/server/runEthicsCheckMutation.js';
import type { Reply } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ request, platform, params }) => {
    const body = (await request.json()) as {
        playerSlotIndex?: number;
        answer?: Reply;
        dependsReason?: string;
    };
    const actorSlot = body.playerSlotIndex;
    if (typeof actorSlot !== 'number') return json({ error: 'playerSlotIndex required' }, { status: 400 });
    if (body.answer !== 'YES' && body.answer !== 'NO' && body.answer !== 'DEPENDS') {
        return json({ error: 'answer required' }, { status: 400 });
    }
    return runEthicsCheckMutation(platform, params.gameId, actorSlot, () => ({
        type: 'ANSWER',
        actorSlot,
        answer: body.answer!,
        dependsReason: body.dependsReason
    }));
};
