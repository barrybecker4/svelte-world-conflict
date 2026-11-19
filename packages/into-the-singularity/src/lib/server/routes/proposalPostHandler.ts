import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { forwardActiveMutation } from '#lib/server/game/room/gameRoomClient.js';
import type { ProposalType, ProposalTerms } from '#lib/game/types.js';
import { requireGameRecordWithState } from '#lib/server/routes/gameLoadResponses.js';
import type { ProposalPostBody } from '#lib/server/game/room/activeGameMutations/applyProposal.js';

type ProposalPostRouteBody = {
    action: 'create' | 'respond';
    playerId: string;
    proposal?: {
        toPlayerId: string;
        fromCompanyId?: string;
        type: ProposalType;
        terms: ProposalTerms;
    };
    response?: {
        proposalId: string;
        response: 'accept' | 'decline' | 'counter';
        counterTerms?: ProposalTerms;
    };
};

export async function handleProposalPost(params: {
    gameId: string;
    body: ProposalPostRouteBody;
    platform: App.Platform;
}): Promise<Response> {
    const storage = GameStorage.create(params.platform);
    const loaded = requireGameRecordWithState(await storage.getGame(params.gameId));
    if (!loaded.ok) {
        return loaded.response;
    }

    if (loaded.game.status !== 'ACTIVE') {
        return json({ error: 'Game is not active' }, { status: 400 });
    }

    const forwardBody: ProposalPostBody = {
        action: params.body.action,
        playerId: params.body.playerId,
        proposal: params.body.proposal,
        response: params.body.response
    };

    return forwardActiveMutation(params.platform, params.gameId, client =>
        client.forwardProposal(params.gameId, forwardBody)
    );
}
