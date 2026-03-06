import { describe, it, expect } from 'vitest';
import { applyRDInvestment } from '../techTree';
import { RD_BASE_COST_PER_PERCENT } from '../../constants/gameConstants';
import { minimalCompany, minimalMacro } from '../../ai/__tests__/aiTestHelpers';

describe('applyRDInvestment', () => {
    it('does not add duplicate milestone unlocks after completion', () => {
        const company = minimalCompany({
            id: 'researcher',
            techState: {
                ...minimalCompany({ id: 'template' }).techState,
                unlockedMilestones: ['advanced_llms'],
                milestoneProgress: new Map()
            } as any
        });
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms']
        });
        const rdSpendForFullUnlock = RD_BASE_COST_PER_PERCENT * 100;

        applyRDInvestment(company, rdSpendForFullUnlock, 'ai_workers_viable', macro);
        applyRDInvestment(company, rdSpendForFullUnlock, 'ai_workers_viable', macro);

        expect(company.techState.unlockedMilestones).toEqual([
            'advanced_llms',
            'ai_workers_viable'
        ]);
    });
});
