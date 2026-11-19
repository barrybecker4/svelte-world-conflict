/**
 * Player visibility rules - determines what information is public vs private
 */

import type { Company, PublicCompanyInfo, GameState, Alliance } from '#lib/game/types.js';
import { normalizeAiCompanyPreset, normalizeAiStance } from '#lib/game/constants/index.js';

export const MAJOR_MILESTONE_KEYWORDS = ['agi', 'asi', 'singularity', 'fusion', 'quantum'];

function isMajorMilestone(milestoneId: string): boolean {
    const milestoneTokens = milestoneId.toLowerCase().split(/[^a-z0-9]+/);
    return MAJOR_MILESTONE_KEYWORDS.some(keyword => milestoneTokens.includes(keyword));
}

/**
 * Get public information about a company
 * This is what other players can see
 */
export function getPublicCompanyInfo(company: Company): PublicCompanyInfo {
    const totalEmployees =
        company.humanEmployees +
        company.aiEmployees.assistants +
        company.aiEmployees.workers +
        company.aiEmployees.managers +
        company.aiEmployees.executives;

    const majorMilestones = company.techState.unlockedMilestones.filter(isMajorMilestone);

    return {
        id: company.id,
        name: company.name,
        industry: company.industry,
        location: company.location,
        ...(company.isAI
            ? {
                  aiDifficulty: company.aiDifficulty,
                  aiStance: normalizeAiStance(company.aiStance),
                  aiCompanyPreset: normalizeAiCompanyPreset(company.aiCompanyPreset)
              }
            : {}),
        status: company.status,
        valuation: company.valuation,
        sharePrice: company.sharePrice,
        trailingAnnualRevenue: company.trailingAnnualRevenue,
        humanEmployees: company.humanEmployees,
        totalEmployees,
        majorMilestones
    };
}

/**
 * Get all public company information for a game state
 */
export function getPublicCompaniesInfo(companies: Map<string, Company>): Map<string, PublicCompanyInfo> {
    const publicInfo = new Map<string, PublicCompanyInfo>();
    for (const [id, company] of companies) {
        publicInfo.set(id, getPublicCompanyInfo(company));
    }
    return publicInfo;
}

/**
 * When the viewer received a negotiation-side reveal, it must name the counterparty
 * so private data is not leaked to every company in the game.
 */
export type PrivateInfoReveal = {
    targetCompanyId: string;
    /** Omit for full private visibility toward that counterparty; empty array means no disclosure. */
    revealedFields?: string[];
};

function revealGrantsAccess(reveal: PrivateInfoReveal, targetCompanyId: string): boolean {
    if (reveal.targetCompanyId !== targetCompanyId) {
        return false;
    }

    if (reveal.revealedFields == null) {
        return true;
    }

    return reveal.revealedFields.length > 0;
}

/**
 * Check if a player can see private information about another company
 * During negotiations, players can choose to reveal specific information
 */
export function canSeePrivateInfo(
    viewerCompanyId: string,
    targetCompanyId: string,
    gameState: GameState,
    reveal?: PrivateInfoReveal | null
): boolean {
    if (viewerCompanyId === targetCompanyId) {
        return true;
    }

    if (reveal != null && revealGrantsAccess(reveal, targetCompanyId)) {
        return true;
    }

    const alliance = gameState.alliances.find(
        (a: Alliance) => a.members.includes(viewerCompanyId) && a.members.includes(targetCompanyId) && a.sharedResearch
    );

    if (alliance) {
        return true;
    }

    return false;
}
