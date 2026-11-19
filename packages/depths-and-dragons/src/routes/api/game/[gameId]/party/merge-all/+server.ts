import { applyPartyMergeAll } from '#lib/server/party/partyActions.js';
import { createPartyPostRoute } from '#lib/server/party/partyRouteFactory.js';

type MergeAllBody = {
    playerSlot?: number;
    claimId?: string;
};

export const POST = createPartyPostRoute<MergeAllBody>({
    errorContext: 'merging all party groups',
    validateBody: body => {
        if (body.playerSlot == null) {
            return { ok: false, error: 'playerSlot required' };
        }
        return { ok: true, playerSlot: body.playerSlot, claimId: body.claimId };
    },
    apply: game => applyPartyMergeAll(game)
});
