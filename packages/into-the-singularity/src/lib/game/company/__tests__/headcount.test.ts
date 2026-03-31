import { describe, it, expect } from 'vitest';
import { calculateAIEquivalent, calculateTotalHeadcount } from '$lib/game/company/workforce/headcount';
import { makeCompany } from '$lib/game/company/testUtils/factories';

describe('workforce headcount', () => {
    it('calculateAIEquivalent is zero for empty AI staff', () => {
        expect(
            calculateAIEquivalent({ assistants: 0, workers: 0, managers: 0, executives: 0 })
        ).toBe(0);
    });

    it('calculateAIEquivalent weights tiers', () => {
        const onlyWorkers = calculateAIEquivalent({ assistants: 0, workers: 10, managers: 0, executives: 0 });
        const onlyExec = calculateAIEquivalent({ assistants: 0, workers: 0, managers: 0, executives: 10 });
        expect(onlyExec).toBeGreaterThan(onlyWorkers);
    });

    it('calculateTotalHeadcount sums humans and AI equivalent', () => {
        const company = makeCompany({
            humanEmployees: 20,
            aiEmployees: { assistants: 0, workers: 10, managers: 0, executives: 0 }
        });
        const equiv = calculateAIEquivalent(company.aiEmployees);
        expect(calculateTotalHeadcount(company)).toBe(20 + equiv);
    });
});
