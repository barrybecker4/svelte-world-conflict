import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '$lib/server/api-utils';
import {
    handleCreateProposal,
    handleRespondToProposal,
    cleanupExpiredProposalsOnGame,
    type CreateProposalBody,
    type RespondProposalBody
} from '$lib/server/routes/proposalHandlers';
import type { ProposalType, ProposalTerms } from '$lib/game/types';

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

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const { gameId } = parsed;
        const body = (await request.json()) as ProposalPostBody;
        const action = body.action;

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        cleanupExpiredProposalsOnGame(game);

        if (action === 'create') {
            return await handleCreateProposal(game, body as CreateProposalBody, storage);
        }
        if (action === 'respond') {
            return await handleRespondToProposal(game, body as RespondProposalBody, storage);
        }

        return json({ error: 'Invalid action' }, { status: 400 });
    } catch (error) {
        return handleApiError(error, 'handling proposal', { gameId: params.gameId, platform });
    }
};
