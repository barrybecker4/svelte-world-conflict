import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import {
    handleCreateProposal,
    handleRespondToProposal,
    cleanupExpiredProposalsOnGame,
    type CreateProposalBody,
    type RespondProposalBody
} from '$lib/server/routes/proposalHandlers';
import type { ProposalType, ProposalTerms } from '$lib/game/types';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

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
        const action = body.action;

        const storage = GameStorage.create(platform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (!game.gameState) {
            return json({ error: 'Game state not initialized' }, { status: 500 });
        }

        cleanupExpiredProposalsOnGame(game);

        if (action === 'create') {
            return await handleCreateProposal(game, body as CreateProposalBody, storage);
        }
        if (action === 'respond') {
            return await handleRespondToProposal(game, body as RespondProposalBody, storage);
        }

        return json({ error: 'Invalid action' }, { status: 400 });
    }
);
