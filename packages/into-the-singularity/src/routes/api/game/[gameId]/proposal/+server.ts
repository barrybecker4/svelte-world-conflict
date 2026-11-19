import type { RequestHandler } from './$types';
import type { ProposalType, ProposalTerms } from '#lib/game/types.js';
import { handleProposalPost } from '#lib/server/routes/proposalPostHandler.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

type ProposalPostBody = {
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

export const POST: RequestHandler = handleGameIdPostRoute(
    'handling proposal',
    async ({ gameId, platform, request }) => {
        const body = (await request.json()) as ProposalPostBody;
        return handleProposalPost({ gameId, body, platform });
    }
);
