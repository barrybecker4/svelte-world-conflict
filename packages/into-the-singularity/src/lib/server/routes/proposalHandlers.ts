/**
 * Proposal route handlers: create and respond, split into small functions.
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { createProposal, respondToProposal, cleanupExpiredProposals } from '$lib/game/proposals/proposals';
import { DealValidator } from '$lib/game/proposals/DealValidator';
import { evaluateProposalForAI } from '$lib/game/ai/AiProposalDecision';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import {
    findCompanyIdByFounderId,
    resolveCompaniesMap,
    resolvePlayersList
} from '$lib/game/proposals/proposalUtils';
import type {
    Company,
    GameRecord,
    PlayerRecord,
    Proposal,
    ProposalTerms,
    ProposalType
} from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export type CreateProposalBody = {
    playerId: string;
    proposal?: {
        toPlayerId: string;
        fromCompanyId?: string;
        type: ProposalType;
        terms: ProposalTerms;
    };
};

export type RespondProposalBody = {
    playerId: string;
    response?: {
        proposalId: string;
        response: 'accept' | 'decline' | 'counter';
        counterTerms?: ProposalTerms;
    };
};

export async function handleCreateProposal(
    game: GameRecord,
    body: CreateProposalBody,
    storage: GameStorage
): Promise<Response> {
    if (!body.proposal) {
        return json({ error: 'Proposal data required' }, { status: 400 });
    }
    if (!game.gameState) {
        return json({ error: 'Game state not found' }, { status: 404 });
    }

    const companies = resolveCompaniesMap(game.gameState);
    const playersList = resolvePlayersList(game, companies);

    const fromPlayer = findSenderPlayer(companies, playersList, body.playerId, body.proposal.fromCompanyId);
    if (!fromPlayer) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    const toPlayer = findTargetPlayer(playersList, body.proposal.toPlayerId, companies);
    if (!toPlayer) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    const companyIds = getCompanyIdsFromPlayers(fromPlayer, toPlayer, companies);
    if (!companyIds) {
        return json({ error: 'Company not found' }, { status: 404 });
    }

    const fromCompany = companies.get(companyIds.fromCompanyId);
    const toCompany = companies.get(companyIds.toCompanyId);
    if (!fromCompany || !toCompany) {
        return json({ error: 'Company not found' }, { status: 404 });
    }

    const validationError = DealValidator.validateProposal(
        game.gameState,
        companyIds.fromCompanyId,
        companyIds.toCompanyId,
        body.proposal.type,
        body.proposal.terms
    );
    if (validationError) {
        return json({ error: validationError }, { status: 400 });
    }

    const proposal = createProposal(
        companyIds.fromCompanyId,
        companyIds.toCompanyId,
        body.proposal.type,
        body.proposal.terms,
        game.gameState
    );

    if (toPlayer.isAI) {
        return handleAiProposalResponse(game, proposal, toCompany, storage, companyIds.fromCompanyId);
    }

    await persistAndNotifyGame(storage, game);
    logger.debug(
        `Proposal ${proposal.id} created from=${companyIds.fromCompanyId} to=${companyIds.toCompanyId} type=${proposal.type}`
    );
    return json({ proposal });
}

function findSenderPlayer(
    companies: Map<string, Company>,
    playersList: PlayerRecord[],
    playerId: string,
    requestFromCompanyId?: string
): PlayerRecord | null {
    let fromPlayer: PlayerRecord | null = playersList.find(player => player.playerId === playerId) ?? null;
    if (!fromPlayer && (requestFromCompanyId || companies.has(playerId))) {
        const key = requestFromCompanyId ?? playerId;
        const senderCompany = companies.get(key);
        if (senderCompany) {
            const found = playersList.find(player => player.playerId === senderCompany.founderId);
            fromPlayer = found ?? null;
        }
    }
    return fromPlayer;
}

function findTargetPlayer(
    playersList: PlayerRecord[],
    toPlayerId: string,
    companies: Map<string, Company>
): PlayerRecord | null {
    let toPlayer: PlayerRecord | null = playersList.find(player => player.playerId === toPlayerId) ?? null;
    if (!toPlayer) {
        const targetCompany = companies.get(toPlayerId);
        if (targetCompany) {
            const found = playersList.find(player => player.playerId === targetCompany.founderId);
            toPlayer = found ?? null;
        }
    }
    return toPlayer;
}

function getCompanyIdsFromPlayers(
    fromPlayer: PlayerRecord,
    toPlayer: PlayerRecord,
    companies: Map<string, Company>
): { fromCompanyId: string; toCompanyId: string } | null {
    const fromCompanyId = fromPlayer.companyId ?? findCompanyIdByFounderId(companies, fromPlayer.playerId);
    const toCompanyId = toPlayer.companyId ?? findCompanyIdByFounderId(companies, toPlayer.playerId);
    if (!fromCompanyId || !toCompanyId) return null;
    return { fromCompanyId, toCompanyId };
}

async function handleAiProposalResponse(
    game: GameRecord,
    proposal: Proposal,
    toCompany: Company,
    storage: GameStorage,
    fromCompanyId: string
): Promise<Response> {
    const difficulty = game.gameState!.config?.aiDifficulty ?? 'medium';
    const aiResponse = evaluateProposalForAI(proposal, game.gameState!, toCompany.id, difficulty);
    const respondResult = respondToProposal(proposal.id, aiResponse.response, game.gameState!);
    if (!respondResult.success) {
        return json({ error: respondResult.error }, { status: 400 });
    }
    await persistAndNotifyGame(storage, game);
    logger.debug(
        `Proposal ${proposal.id} ai_response=${aiResponse.response} from=${fromCompanyId} to=${toCompany.id} type=${proposal.type}`
    );

    const proposalsMap = game.gameState!.proposals;
    const counterProposal = respondResult.newProposalId
        ? proposalsMap.get(respondResult.newProposalId)
        : undefined;
    return json({
        proposal,
        aiResponse: aiResponse.response,
        newProposalId: respondResult.newProposalId,
        counterProposal: counterProposal ?? undefined
    });
}

async function persistAndNotifyGame(storage: GameStorage, game: GameRecord): Promise<void> {
    await storage.saveGame(game);
    await WebSocketNotifications.gameUpdate(game);
}

export async function handleRespondToProposal(
    game: GameRecord,
    body: RespondProposalBody,
    storage: GameStorage
): Promise<Response> {
    if (!body.response) {
        return json({ error: 'Response data required' }, { status: 400 });
    }
    if (!game.gameState) {
        return json({ error: 'Game state not found' }, { status: 404 });
    }

    const proposalId = body.response.proposalId;
    const proposal = game.gameState.proposals.get(proposalId);
    if (!proposal) {
        return json({ error: 'Proposal not found' }, { status: 404 });
    }

    const companies = resolveCompaniesMap(game.gameState);
    const playersList = resolvePlayersList(game, companies);
    const playerRecord = playersList.find(player => player.playerId === body.playerId);
    if (!playerRecord) {
        return json({ error: 'Player not found' }, { status: 404 });
    }

    const responderCompanyId =
        playerRecord.companyId ?? findCompanyIdByFounderId(companies, playerRecord.playerId);
    if (!responderCompanyId) {
        return json({ error: 'Company not found for player' }, { status: 404 });
    }
    if (proposal.toCompanyId !== responderCompanyId) {
        return json({ error: 'Not authorized to respond to this proposal' }, { status: 403 });
    }

    const result = respondToProposal(
        proposalId,
        body.response.response,
        game.gameState,
        body.response.counterTerms
    );
    if (!result.success) {
        return json({ error: result.error }, { status: 400 });
    }

    await persistAndNotifyGame(storage, game);
    logger.debug(
        `Proposal ${proposalId} response=${body.response.response} by=${body.playerId} company=${responderCompanyId}`
    );
    return json({ success: true, newProposalId: result.newProposalId });
}

export function cleanupExpiredProposalsOnGame(game: GameRecord): void {
    if (game.gameState) {
        cleanupExpiredProposals(game.gameState);
    }
}
