import type { Company, GameState } from '#lib/game/types.js';
import { getCompanyList } from '#lib/game/utils/companyUtils.js';
import { clampNetWorthMomentumPercent } from '#lib/game/utils/formatNetWorthMomentumPercent.js';

export interface RivalSummary {
    rival: Company;
    netWorthGap: number;
    momentumDeltaPct: number;
    suggestion: string;
}

export interface IndustryRaceRow {
    companyId: string;
    name: string;
    netWorth: number;
    isYou: boolean;
    isBankrupt: boolean;
    progressPct: number;
    momentumPct: number;
}

function safeRatio(numerator: number, denominator: number): number {
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return 0;
    return numerator / denominator;
}

function companyMomentumPct(company: Company): number {
    const baseline = company.valuationAtStartOfYear || company.valuation || 0;
    if (baseline <= 0) return 0;
    return clampNetWorthMomentumPercent(safeRatio((company.netWorth ?? 0) - baseline, baseline) * 100);
}

function getSuggestion(me: Company, rival: Company): string {
    const rdDiff = (rival.weeklyBudget?.rdPercent ?? 0) - (me.weeklyBudget?.rdPercent ?? 0);
    if (rdDiff > 0.1) return 'Increase R&D allocation to close innovation gap';
    const marginDiff = (rival.profitMargin ?? 0) - (me.profitMargin ?? 0);
    if (marginDiff > 0.03) return 'Trim costs to improve profit margin pressure';
    const brandDiff = (rival.brandStrength ?? 0) - (me.brandStrength ?? 0);
    if (brandDiff > 3) return 'Increase marketing to defend market share';
    return 'Maintain pace and defend net worth lead';
}

export function getIndustryPeers(state: GameState, company: Company | null): Company[] {
    if (!company) return [];
    return getCompanyList(state.companies).filter(
        candidate => candidate.status === 'active' && candidate.industry === company.industry
    );
}

export function getNearestRivalSummary(state: GameState, company: Company | null): RivalSummary | null {
    if (!company) return null;
    const peers = getIndustryPeers(state, company).filter(peer => peer.id !== company.id);
    if (peers.length === 0) return null;
    const nearest = peers.reduce(
        (best, peer) => {
            const peerGap = Math.abs((peer.netWorth ?? 0) - (company.netWorth ?? 0));
            if (!best) return { peer, gap: peerGap };
            return peerGap < best.gap ? { peer, gap: peerGap } : best;
        },
        null as { peer: Company; gap: number } | null
    );
    if (!nearest) return null;
    return {
        rival: nearest.peer,
        netWorthGap: (nearest.peer.netWorth ?? 0) - (company.netWorth ?? 0),
        momentumDeltaPct: companyMomentumPct(nearest.peer) - companyMomentumPct(company),
        suggestion: getSuggestion(company, nearest.peer)
    };
}

export function getIndustryRaceRows(state: GameState, company: Company | null): IndustryRaceRow[] {
    if (!company) return [];
    const peers = getIndustryPeers(state, company);
    if (peers.length === 0) return [];
    const ranked = [...peers].sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
    const leaderNetWorth = Math.max(1, ranked[0]?.netWorth ?? 1);
    return ranked.map(entry => ({
        companyId: entry.id,
        name: entry.name,
        netWorth: entry.netWorth ?? 0,
        isYou: entry.id === company.id,
        isBankrupt: entry.status === 'bankrupt',
        progressPct: Math.max(8, Math.min(100, safeRatio(entry.netWorth ?? 0, leaderNetWorth) * 100)),
        momentumPct: companyMomentumPct(entry)
    }));
}
