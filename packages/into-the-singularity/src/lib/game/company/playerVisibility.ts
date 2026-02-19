/**
 * Player visibility rules - determines what information is public vs private
 */

import type { Company, PublicCompanyInfo, GameState, Alliance } from '$lib/game/types';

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

    // Only show major milestones (unlocked ones)
    const majorMilestones = company.techState.unlockedMilestones.filter(m =>
        // Filter to only show significant milestones
        m.includes('AGI') || m.includes('ASI') || m.includes('singularity') ||
        m.includes('fusion') || m.includes('quantum')
    );

    return {
        id: company.id,
        name: company.name,
        industry: company.industry,
        location: company.location,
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
 * Check if a player can see private information about another company
 * During negotiations, players can choose to reveal specific information
 */
export function canSeePrivateInfo(
    viewerCompanyId: string,
    targetCompanyId: string,
    gameState: GameState,
    revealedInfo?: string[]
): boolean {
    // Same company can always see their own info
    if (viewerCompanyId === targetCompanyId) {
        return true;
    }

    // Check if information was explicitly revealed during negotiations
    if (revealedInfo && revealedInfo.length > 0) {
        return true;
    }

    // Check if companies are in an alliance with shared information
    const alliance = gameState.alliances.find((a: Alliance) =>
        a.members.includes(viewerCompanyId) &&
        a.members.includes(targetCompanyId) &&
        a.sharedResearch
    );

    if (alliance) {
        return true;
    }

    return false;
}
