import type { AIDecisionContext } from '../../shared/context';
import { getCashStressLevel } from '../../shared/cashStress';

/** Tilt RD/marketing when behind on net worth (multiplayer) or slightly ease when leading with cash. */
export function applyNetWorthTilt(
    context: AIDecisionContext,
    base: number,
    kind: 'rd' | 'marketing',
    cashRatio: number
): number {
    const { netWorthRank, activeCompanyCount, leaderNetWorth, netWorthGapToLeader, difficulty } = context;
    if (activeCompanyCount <= 1) return base;

    // Chasing the leader at the cost of already-losing operations deepens the bleed. Hold base.
    if ((context.company.profitMargin ?? 0) < 0) return base;
    if (getCashStressLevel(context.company, context.macro) !== 'none') return base;

    const gapRatio = leaderNetWorth > 0 ? netWorthGapToLeader / leaderNetWorth : 0;

    if (netWorthRank > 1) {
        if (kind === 'rd') {
            const push = Math.min(8, 3 + gapRatio * 12);
            let out =
                difficulty === 'easy' ? base + push * 0.5 : difficulty === 'medium' ? base + push * 0.75 : base + push;
            if (difficulty === 'hard') out += 3;
            return out;
        }
        const push = Math.min(5, 2 + gapRatio * 8);
        let out =
            difficulty === 'easy' ? base + push * 0.5 : difficulty === 'medium' ? base + push * 0.75 : base + push;
        if (difficulty === 'hard') out += 2;
        return out;
    }

    if (netWorthRank === 1 && cashRatio > 0.25) {
        const pullRd = Math.min(4, 2 + gapRatio * 2);
        const pullMkt = Math.min(3, 1.5);
        if (kind === 'rd') {
            const pull = difficulty === 'hard' ? pullRd * 0.5 : pullRd;
            return base - pull;
        }
        const pull = difficulty === 'hard' ? pullMkt * 0.5 : pullMkt;
        return base - pull;
    }

    return base;
}
