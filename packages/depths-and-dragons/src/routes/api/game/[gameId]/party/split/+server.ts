import { applyPartySplit } from '#lib/server/party/partyActions.js';
import { createPartyPostRoute } from '#lib/server/party/partyRouteFactory.js';

type SplitBody = {
    playerSlot?: number;
    takeSlots?: number[];
    claimId?: string;
};

export const POST = createPartyPostRoute<SplitBody>({
    errorContext: 'splitting party',
    validateBody: body => {
        if (body.playerSlot == null || !Array.isArray(body.takeSlots)) {
            return { ok: false, error: 'playerSlot and takeSlots required' };
        }
        return { ok: true, playerSlot: body.playerSlot, claimId: body.claimId };
    },
    apply: (game, body) => applyPartySplit(game, body.playerSlot!, body.takeSlots!)
});
