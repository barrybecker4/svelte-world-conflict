/**
 * API route for creating and responding to proposals
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { createProposal, respondToProposal, cleanupExpiredProposals } from '$lib/game/proposals/proposals';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import type { Proposal, ProposalType, ProposalTerms, GameRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const body = await request.json() as {
            action: 'create' | 'respond';
            playerId: string;
            proposal?: {
                toPlayerId: string;
                type: ProposalType;
                terms: ProposalTerms;
            };
            response?: {
                proposalId: string;
                response: 'accept' | 'decline' | 'counter';
                counterTerms?: ProposalTerms;
            };
        };

        const { action, playerId } = body;

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // Clean up expired proposals
        cleanupExpiredProposals(game.gameState);

        if (action === 'create') {
            return await handleCreateProposal(game, body, storage);
        } else if (action === 'respond') {
            return await handleRespondToProposal(game, body, storage);
        } else {
            return json({ error: 'Invalid action' }, { status: 400 });
        }
    } catch (error) {
        return handleApiError(error, 'handling proposal', { gameId: params.gameId, platform });
    }
};

/**
 * Handle proposal creation
 */
async function handleCreateProposal(
    game: GameRecord,
    body: {
        playerId: string;
        proposal?: {
            toPlayerId: string;
            type: ProposalType;
            terms: ProposalTerms;
        };
    },
    storage: GameStorage
) {
    if (!body.proposal) {
        return json({ error: 'Proposal data required' }, { status: 400 });
    }

    if (!game.gameState) {
        return json({ error: 'Game state not found' }, { status: 404 });
    }

    const { toPlayerId, type, terms } = body.proposal;
    const { playerId } = body;

    // Find player records to get company IDs
    const fromPlayer = game.players.find(p => p.playerId === playerId);
    const toPlayer = game.players.find(p => p.playerId === toPlayerId);

    if (!fromPlayer || !toPlayer) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    // Validate companies exist
    const fromCompany = game.gameState.companies.get(fromPlayer.companyId!);
    const toCompany = game.gameState.companies.get(toPlayer.companyId!);

    if (!fromCompany || !toCompany) {
        return json({ error: 'Company not found' }, { status: 404 });
    }

    // Create proposal using company IDs
    const proposal = createProposal(fromPlayer.companyId!, toPlayer.companyId!, type, terms, game.gameState);
    await storage.saveGame(game);

    // Notify clients
    await WebSocketNotifications.gameUpdate(game);

    logger.info(`Proposal ${proposal.id} created from ${fromPlayer.companyId} to ${toPlayer.companyId}`);

    return json({ proposal });
}

/**
 * Handle proposal response
 */
async function handleRespondToProposal(
    game: GameRecord,
    body: {
        playerId: string;
        response?: {
            proposalId: string;
            response: 'accept' | 'decline' | 'counter';
            counterTerms?: ProposalTerms;
        };
    },
    storage: GameStorage
) {
    if (!body.response) {
        return json({ error: 'Response data required' }, { status: 400 });
    }

    if (!game.gameState) {
        return json({ error: 'Game state not found' }, { status: 404 });
    }

    const { proposalId, response, counterTerms } = body.response;
    const { playerId } = body;

    // Verify the responder is the target of the proposal
    const proposal = game.gameState.proposals.get(proposalId);
    if (!proposal) {
        return json({ error: 'Proposal not found' }, { status: 404 });
    }

    // Find player's company
    const playerRecord = game.players.find(p => p.playerId === playerId);
    if (!playerRecord) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    if (proposal.toPlayerId !== playerRecord.companyId) {
        return json({ error: 'Not authorized to respond to this proposal' }, { status: 403 });
    }

    const result = respondToProposal(proposalId, response, game.gameState, counterTerms);

    if (!result.success) {
        return json({ error: result.error }, { status: 400 });
    }

    await storage.saveGame(game);

    // Notify clients
    await WebSocketNotifications.gameUpdate(game);

    logger.info(`Proposal ${proposalId} ${response} by ${playerId}`);

    return json({
        success: true,
        newProposalId: result.newProposalId
    });
}
