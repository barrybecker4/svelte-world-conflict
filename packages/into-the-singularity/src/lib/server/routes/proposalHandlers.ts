/**
 * Proposal route handlers: create and respond, split into small functions.
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { createProposal, respondToProposal, cleanupExpiredProposals } from '$lib/game/proposals/proposals';
import { DealValidator } from '$lib/game/proposals/DealValidator';
import { evaluateProposalForAI } from '$lib/game/ai/AiProposalDecision';
import { broadcastGameAction, broadcastGameSnapshot } from '$lib/server/websocket/gameBroadcast';
import { notifyGameRoom } from '$lib/server/game/room/gameRoomClient';
import { findCompanyIdByFounderId, resolveCompaniesMap, resolvePlayersList } from '$lib/game/proposals/proposalUtils';
import type { Company, GameRecord, GameState, Proposal, ProposalTerms, ProposalType } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import type { GameRecordWithState } from './gameLoadResponses';
import { resolveCreateProposalContext } from './proposalContext';
import type { SingularityWireAction } from '$lib/game/actions/types';
import type { ReduceSingularityResult } from '$lib/game/actions/reduce';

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
    game: GameRecordWithState,
    body: CreateProposalBody,
    storage: GameStorage,
    platform?: App.Platform
): Promise<Response> {
    if (!body.proposal) {
        return json({ error: 'Proposal data required' }, { status: 400 });
    }

    const context = resolveCreateProposalContext(
        game,
        body.playerId,
        body.proposal.toPlayerId,
        body.proposal.fromCompanyId
    );
    if (!context) {
        return json({ error: 'Company not found' }, { status: 404 });
    }
    const { companies, fromCompanyId, toCompanyId, toPlayer, toCompany } = context;

    const validationError = DealValidator.validateProposal(
        game.gameState,
        fromCompanyId,
        toCompanyId,
        body.proposal.type,
        body.proposal.terms
    );
    if (validationError) {
        return json({ error: validationError }, { status: 400 });
    }

    const proposal = createProposal(
        fromCompanyId,
        toCompanyId,
        body.proposal.type,
        body.proposal.terms,
        game.gameState
    );

    if (toPlayer.isAI) {
        return handleAiProposalResponse(game, proposal, toCompany, storage, fromCompanyId, body.playerId, platform);
    }

    const createAction: SingularityWireAction = {
        type: 'proposal_create',
        playerId: body.playerId,
        fromCompanyId,
        toCompanyId,
        proposalType: body.proposal.type,
        terms: body.proposal.terms
    };
    const createResult: ReduceSingularityResult = { presentation: { proposalId: proposal.id } };
    await persistAndNotifyGame(storage, game, platform, { action: createAction, result: createResult });
    logger.debug(`Proposal ${proposal.id} created from=${fromCompanyId} to=${toCompanyId} type=${proposal.type}`);
    return json({ proposal });
}

async function handleAiProposalResponse(
    game: GameRecordWithState,
    proposal: Proposal,
    toCompany: Company,
    storage: GameStorage,
    fromCompanyId: string,
    playerId: string,
    platform?: App.Platform
): Promise<Response> {
    const state = game.gameState;
    const difficulty = state.config?.aiDifficulty ?? 'medium';
    const aiResponse = evaluateProposalForAI(proposal, state, toCompany.id, difficulty);
    const respondResult = respondToProposal(proposal.id, aiResponse.response, state);
    if (!respondResult.success) {
        return json({ error: respondResult.error }, { status: 400 });
    }

    const createAction: SingularityWireAction = {
        type: 'proposal_create',
        playerId,
        fromCompanyId,
        toCompanyId: toCompany.id,
        proposalType: proposal.type,
        terms: proposal.terms
    };
    const createResult: ReduceSingularityResult = {
        presentation: {
            proposalId: proposal.id,
            aiResponse: aiResponse.response,
            newProposalId: respondResult.newProposalId,
            acquisitionImpact: respondResult.acquisitionImpact,
            playerDealEventId: respondResult.playerDealEventId
        }
    };
    await persistAndNotifyGame(storage, game, platform, { action: createAction, result: createResult });
    logger.debug(
        `Proposal ${proposal.id} ai_response=${aiResponse.response} from=${fromCompanyId} to=${toCompany.id} type=${proposal.type}`
    );

    const proposalsMap = state.proposals;
    const counterProposal = respondResult.newProposalId ? proposalsMap.get(respondResult.newProposalId) : undefined;
    return json({
        proposal,
        aiResponse: aiResponse.response,
        newProposalId: respondResult.newProposalId,
        counterProposal: counterProposal ?? undefined,
        ...(respondResult.acquisitionImpact !== undefined && {
            acquisitionImpact: respondResult.acquisitionImpact,
            playerDealEventId: respondResult.playerDealEventId
        })
    });
}

async function persistAndNotifyGame(
    storage: GameStorage,
    game: GameRecord,
    platform: App.Platform | undefined,
    actionBroadcast?: { action: SingularityWireAction; result: ReduceSingularityResult }
): Promise<void> {
    await storage.saveGame(game);
    if (actionBroadcast && game.gameState) {
        game.gameState.actionSeq = (game.gameState.actionSeq ?? 0) + 1;
        broadcastGameAction(game.gameId, game.gameState, actionBroadcast.action, actionBroadcast.result).catch(() => {});
        broadcastGameSnapshot(game.gameId, game.gameState, game.players).catch(() => {});
    }
    if (platform) {
        void notifyGameRoom(game.gameId, platform);
    }
}

function resolveResponderCompanyForPlayer(
    game: GameRecord,
    gameState: GameState,
    playerId: string
): { ok: true; companyId: string } | { ok: false; error: string; status: 404 } {
    const companies = resolveCompaniesMap(gameState);
    const playersList = resolvePlayersList(game, companies);
    const playerRecord = playersList.find(player => player.playerId === playerId);
    if (!playerRecord) {
        return { ok: false, error: 'Player not found', status: 404 };
    }
    const companyId = playerRecord.companyId ?? findCompanyIdByFounderId(companies, playerRecord.playerId);
    if (!companyId) {
        return { ok: false, error: 'Company not found for player', status: 404 };
    }
    return { ok: true, companyId };
}

export async function handleRespondToProposal(
    game: GameRecordWithState,
    body: RespondProposalBody,
    storage: GameStorage,
    platform?: App.Platform
): Promise<Response> {
    if (!body.response) {
        return json({ error: 'Response data required' }, { status: 400 });
    }

    const proposalId = body.response.proposalId;
    const proposal = game.gameState.proposals.get(proposalId);
    if (!proposal) {
        return json({ error: 'Proposal not found' }, { status: 404 });
    }

    const responder = resolveResponderCompanyForPlayer(game, game.gameState, body.playerId);
    if (!responder.ok) {
        return json({ error: responder.error }, { status: responder.status });
    }
    if (proposal.toCompanyId !== responder.companyId) {
        return json({ error: 'Not authorized to respond to this proposal' }, { status: 403 });
    }

    const result = respondToProposal(proposalId, body.response.response, game.gameState, body.response.counterTerms);
    if (!result.success) {
        return json({ error: result.error }, { status: 400 });
    }

    const respondAction: SingularityWireAction = {
        type: 'proposal_respond',
        playerId: body.playerId,
        proposalId,
        response: body.response.response,
        counterTerms: body.response.counterTerms
    };
    const respondResult2: ReduceSingularityResult = {
        presentation: {
            newProposalId: result.newProposalId,
            acquisitionImpact: result.acquisitionImpact,
            playerDealEventId: result.playerDealEventId
        }
    };
    await persistAndNotifyGame(storage, game, platform, { action: respondAction, result: respondResult2 });
    logger.debug(
        `Proposal ${proposalId} response=${body.response.response} by=${body.playerId} company=${responder.companyId}`
    );
    return json({ success: true, newProposalId: result.newProposalId });
}

export function cleanupExpiredProposalsOnGame(game: GameRecord): void {
    if (game.gameState) {
        cleanupExpiredProposals(game.gameState);
    }
}
