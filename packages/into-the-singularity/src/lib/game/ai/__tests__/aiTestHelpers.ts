// AI test helpers. Shared minimal-state fixtures live in `#lib/game/fixtures/minimalGameStateFixture.js`
// so non-test code (e.g. the singularity timeline batch runner) can import them without depending on
// a `__tests__` directory. AI-specific helpers (e.g. `minimalAiDecisionContext`) stay here.

import { DEFAULT_AI_STANCE } from '#lib/game/constants/index.js';
import type { AIDecisionContext } from '../shared/context';

export { minimalCompany, minimalGameState, minimalMacro } from '#lib/game/fixtures/minimalGameStateFixture.js';

import { minimalMacro } from '#lib/game/fixtures/minimalGameStateFixture.js';

export function minimalAiDecisionContext(
    partial: Partial<AIDecisionContext> & Pick<AIDecisionContext, 'company'>
): AIDecisionContext {
    const c = partial.company;
    const nw = c.netWorth ?? 0;
    return {
        company: partial.company,
        macro: partial.macro ?? minimalMacro(),
        gameYear: partial.gameYear ?? 2035,
        difficulty: partial.difficulty ?? 'medium',
        stance: partial.stance ?? partial.company.aiStance ?? DEFAULT_AI_STANCE,
        aiCompanyPreset: partial.aiCompanyPreset ?? partial.company.aiCompanyPreset,
        profile: partial.profile,
        currentDate: partial.currentDate,
        netWorthRank: partial.netWorthRank ?? 1,
        activeCompanyCount: partial.activeCompanyCount ?? 1,
        leaderNetWorth: partial.leaderNetWorth ?? nw,
        netWorthGapToLeader: partial.netWorthGapToLeader ?? 0
    };
}
