import { applyPartyMerge } from '#lib/server/party/partyActions.js';
import { createPartyPostRoute } from '#lib/server/party/partyRouteFactory.js';

type MergeBody = {
    playerSlot?: number;
    withGroupId?: string;
    claimId?: string;
};

export const POST = createPartyPostRoute<MergeBody>({
    errorContext: 'merging party groups',
    validateBody: body => {
        if (body.playerSlot == null || !body.withGroupId) {
            return { ok: false, error: 'playerSlot and withGroupId required' };
        }
        return { ok: true, playerSlot: body.playerSlot, claimId: body.claimId };
    },
    apply: (game, body) => applyPartyMerge(game, body.playerSlot!, body.withGroupId!)
});
