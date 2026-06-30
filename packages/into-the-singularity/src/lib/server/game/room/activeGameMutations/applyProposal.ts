import { createProposal, respondToProposal, cleanupExpiredProposals } from '$lib/game/proposals/proposals';
import { DealValidator } from '$lib/game/proposals/DealValidator';
import { evaluateProposalForAI } from '$lib/game/ai/AiProposalDecision';
import { findCompanyIdByFounderId, resolveCompaniesMap, resolvePlayersList } from '$lib/game/proposals/proposalUtils';
import type { Company, GameRecord, GameState, Proposal, ProposalTerms, ProposalType } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { resolveCreateProposalContext } from '$lib/server/routes/proposalContext';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import type { SingularityWireAction } from '$lib/game/actions/types';
import type { ReduceSingularityResult } from '$lib/game/actions/reduce';
import { persistMutationWithAction } from './persistAndBroadcast';
import type { MutationLoopContext, MutationResult } from './types';

export type ProposalPostBody = {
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

export async function applyProposalMutation(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    body: ProposalPostBody
): Promise<MutationResult> {
    cleanupExpiredProposals(loop.state);

    if (body.action === 'create') {
        return applyCreateProposal(loop, gameStorage, workerUrl, body);
    }
    if (body.action === 'respond') {
        return applyRespondToProposal(loop, gameStorage, workerUrl, body);
    }
    return { ok: false, status: 400, body: { error: 'Invalid action' } };
}

async function applyCreateProposal(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    body: ProposalPostBody
): Promise<MutationResult> {
    if (!body.proposal) {
        return { ok: false, status: 400, body: { error: 'Proposal data required' } };
    }

    const game = loop.gameRecord;
    game.gameState = loop.state;

    const context = resolveCreateProposalContext(
        { ...game, gameState: loop.state },
        body.playerId,
        body.proposal.toPlayerId,
        body.proposal.fromCompanyId
    );
    if (!context) {
        return { ok: false, status: 404, body: { error: 'Company not found' } };
    }
    const { fromCompanyId, toCompanyId, toPlayer, toCompany } = context;

    const validationError = DealValidator.validateProposal(
        loop.state,
        fromCompanyId,
        toCompanyId,
        body.proposal.type,
        body.proposal.terms
    );
    if (validationError) {
        return { ok: false, status: 400, body: { error: validationError } };
    }

    const proposal = createProposal(
        fromCompanyId,
        toCompanyId,
        body.proposal.type,
        body.proposal.terms,
        loop.state
    );

    if (toPlayer.isAI) {
        return applyAiProposalResponse(loop, gameStorage, workerUrl, proposal, toCompany, fromCompanyId, body.playerId);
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
    await persistMutationWithAction(loop, gameStorage, workerUrl, createAction, createResult);
    logger.debug(`Proposal ${proposal.id} created from=${fromCompanyId} to=${toCompanyId} type=${proposal.type}`);
    return { ok: true, status: 200, body: { proposal } };
}

async function applyAiProposalResponse(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    proposal: Proposal,
    toCompany: Company,
    fromCompanyId: string,
    playerId: string
): Promise<MutationResult> {
    const state = loop.state;
    const difficulty = state.config?.aiDifficulty ?? 'medium';
    const aiResponse = evaluateProposalForAI(proposal, state, toCompany.id, difficulty);
    const respondResult = respondToProposal(proposal.id, aiResponse.response, state);
    if (!respondResult.success) {
        return { ok: false, status: 400, body: { error: respondResult.error ?? 'Proposal response failed' } };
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
    await persistMutationWithAction(loop, gameStorage, workerUrl, createAction, createResult);

    const counterProposal = respondResult.newProposalId
        ? state.proposals.get(respondResult.newProposalId)
        : undefined;
    return {
        ok: true,
        status: 200,
        body: {
            proposal,
            aiResponse: aiResponse.response,
            newProposalId: respondResult.newProposalId,
            counterProposal: counterProposal ?? undefined,
            ...(respondResult.acquisitionImpact !== undefined && {
                acquisitionImpact: respondResult.acquisitionImpact,
                playerDealEventId: respondResult.playerDealEventId
            })
        }
    };
}

async function applyRespondToProposal(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    body: ProposalPostBody
): Promise<MutationResult> {
    if (!body.response) {
        return { ok: false, status: 400, body: { error: 'Response data required' } };
    }

    const proposalId = body.response.proposalId;
    const proposal = loop.state.proposals.get(proposalId);
    if (!proposal) {
        return { ok: false, status: 404, body: { error: 'Proposal not found' } };
    }

    const responder = resolveResponderCompanyForPlayer(loop.gameRecord, loop.state, body.playerId);
    if (!responder.ok) {
        return { ok: false, status: responder.status, body: { error: responder.error } };
    }
    if (proposal.toCompanyId !== responder.companyId) {
        return { ok: false, status: 403, body: { error: 'Not authorized to respond to this proposal' } };
    }

    const result = respondToProposal(
        proposalId,
        body.response.response,
        loop.state,
        body.response.counterTerms
    );
    if (!result.success) {
        return { ok: false, status: 400, body: { error: result.error ?? 'Proposal response failed' } };
    }

    const respondAction: SingularityWireAction = {
        type: 'proposal_respond',
        playerId: body.playerId,
        proposalId,
        response: body.response.response,
        counterTerms: body.response.counterTerms
    };
    const respondResult: ReduceSingularityResult = {
        presentation: {
            newProposalId: result.newProposalId,
            acquisitionImpact: result.acquisitionImpact,
            playerDealEventId: result.playerDealEventId
        }
    };
    await persistMutationWithAction(loop, gameStorage, workerUrl, respondAction, respondResult);
    return { ok: true, status: 200, body: { success: true, newProposalId: result.newProposalId } };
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
