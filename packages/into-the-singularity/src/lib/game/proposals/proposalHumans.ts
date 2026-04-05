import type { Company, GameState, Proposal } from '../types';
import { findCompanyIdByFounderId } from './proposalUtils';

export function collectHumanCompanyIds(
    companies: Map<string, Company>,
    players: { playerId: string; companyId?: string; isAI: boolean }[]
): Set<string> {
    const humanCompanyIds = new Set<string>();
    for (const p of players) {
        if (p.isAI) continue;
        const cid = p.companyId ?? findCompanyIdByFounderId(companies, p.playerId);
        if (cid) humanCompanyIds.add(cid);
    }
    return humanCompanyIds;
}

export function hasPendingProposalForCompanies(
    proposals: Map<string, Proposal>,
    companyIds: Set<string>
): boolean {
    for (const p of proposals.values()) {
        if (p.status !== 'pending') continue;
        if (companyIds.has(p.fromCompanyId) || companyIds.has(p.toCompanyId)) {
            return true;
        }
    }
    return false;
}

export function hasPendingProposalsInvolvingHumans(
    gameState: GameState,
    players: { playerId: string; companyId?: string; isAI: boolean }[]
): boolean {
    const humanCompanyIds = collectHumanCompanyIds(gameState.companies, players);
    if (humanCompanyIds.size === 0) return false;

    const proposals = gameState.proposals;
    if (!proposals || proposals.size === 0) return false;

    return hasPendingProposalForCompanies(proposals, humanCompanyIds);
}
