/**
 * API route for creating and responding to proposals
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { createProposal, respondToProposal, cleanupExpiredProposals } from '$lib/game/proposals/proposals';
import { DealValidator } from '$lib/game/proposals/DealValidator';
import { evaluateProposalForAI } from '$lib/game/ai/AiProposalDecision';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import {
    findCompanyIdByFounderId,
    resolveCompaniesMap,
    resolvePlayersList
} from '$lib/game/proposals/proposalUtils';
import type { ProposalType, ProposalTerms, GameRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const body = (await request.json()) as {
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
            fromCompanyId?: string;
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

    const { toPlayerId, fromCompanyId: requestFromCompanyId, type, terms } = body.proposal;
    const { playerId } = body;

    const companies = resolveCompaniesMap(game.gameState);
    const playersList = resolvePlayersList(game, companies);

    // Find sender player: by playerId, or by company id (requestFromCompanyId / playerId as company id)
    let fromPlayer = playersList.find(p => p.playerId === playerId);
    if (!fromPlayer && (requestFromCompanyId || companies.has(playerId))) {
        const senderCompany = companies.get(requestFromCompanyId ?? playerId);
        if (senderCompany) {
            fromPlayer = playersList.find(p => p.playerId === senderCompany.founderId);
        }
    }
    if (!fromPlayer) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    // Resolve target player: by playerId (founderId) or by company id
    let toPlayer = playersList.find(p => p.playerId === toPlayerId);
    if (!toPlayer) {
        const targetCompany = companies.get(toPlayerId);
        if (targetCompany) {
            toPlayer = playersList.find(p => p.playerId === targetCompany.founderId);
        }
    }
    if (!toPlayer) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    // Resolve company IDs (players may not have companyId set on older saves)
    const fromCompanyId = fromPlayer.companyId ?? findCompanyIdByFounderId(companies, fromPlayer.playerId);
    const toCompanyId = toPlayer.companyId ?? findCompanyIdByFounderId(companies, toPlayer.playerId);

    if (!fromCompanyId || !toCompanyId) {
        return json({ error: 'Company not found' }, { status: 404 });
    }

    const fromCompany = companies.get(fromCompanyId);
    const toCompany = companies.get(toCompanyId);
    if (!fromCompany || !toCompany) {
        return json({ error: 'Company not found' }, { status: 404 });
    }

    const validationError = DealValidator.validateProposal(game.gameState, fromCompanyId, toCompanyId, type, terms);
    if (validationError) {
        return json({ error: validationError }, { status: 400 });
    }

    // Create proposal using company IDs
    const proposal = createProposal(fromCompanyId, toCompanyId, type, terms, game.gameState);

    if (toPlayer.isAI) {
        const difficulty = game.gameState.config?.aiDifficulty ?? 'medium';
        const aiResponse = evaluateProposalForAI(proposal, game.gameState, toCompany.id, difficulty);
        const respondResult = respondToProposal(
            proposal.id,
            aiResponse.response,
            game.gameState,
            aiResponse.counterTerms
        );
        if (!respondResult.success) {
            return json({ error: respondResult.error }, { status: 400 });
        }
        await storage.saveGame(game);
        await WebSocketNotifications.gameUpdate(game);
        logger.info(`Proposal ${proposal.id} AI ${aiResponse.response} from ${toCompanyId}`);
        const counterProposal = respondResult.newProposalId
            ? game.gameState.proposals.get(respondResult.newProposalId)
            : undefined;
        return json({
            proposal,
            aiResponse: aiResponse.response,
            newProposalId: respondResult.newProposalId,
            counterProposal: counterProposal ?? undefined
        });
    }

    await storage.saveGame(game);

    // Notify clients
    await WebSocketNotifications.gameUpdate(game);

    logger.info(`Proposal ${proposal.id} created from ${fromCompanyId} to ${toCompanyId}`);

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

    const proposal = game.gameState.proposals.get(proposalId);
    if (!proposal) {
        return json({ error: 'Proposal not found' }, { status: 404 });
    }

    const companies = resolveCompaniesMap(game.gameState);
    const playersList = resolvePlayersList(game, companies);
    const playerRecord = playersList.find(p => p.playerId === playerId);
    if (!playerRecord) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    const responderCompanyId =
        playerRecord.companyId ?? findCompanyIdByFounderId(companies, playerRecord.playerId);

    if (!responderCompanyId) {
        return json({ error: 'Company not found for player' }, { status: 404 });
    }

    if (proposal.toPlayerId !== responderCompanyId) {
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
