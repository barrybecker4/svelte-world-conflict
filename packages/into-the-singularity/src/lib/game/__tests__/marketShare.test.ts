import { describe, it, expect } from 'vitest';
import type { Company, Industry } from '#lib/game/types.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { MARKET_SHARE_FLOOR_PERCENT, MARKET_SHARE_BASE_CAP_PERCENT } from '#lib/game/constants/gameConstants.js';
import { makeCompany, makeMacro as makeBaseMacro } from '#lib/game/company/testUtils/factories.js';

function makeMacro(regulatoryOverrides?: Partial<Record<Industry, number>>) {
    const regulatoryEnvironment: Record<Industry, number> = {
        ai_ml: 0.5,
        robotics: 0.5,
        biotech: 0.5,
        energy: 0.5,
        finance: 0.5,
        semiconductors: 0.5,
        consumer_tech: 0.5,
        defense: 0.5
    };
    if (regulatoryOverrides) {
        for (const [k, v] of Object.entries(regulatoryOverrides)) {
            regulatoryEnvironment[k as Industry] = v;
        }
    }
    return makeBaseMacro({ regulatoryEnvironment });
}

describe('CorporateCalculator.computeCompetitivenessScore', () => {
    it('returns equal score for equal inputs', () => {
        const a = makeCompany({
            industry: 'ai_ml',
            productQuality: 50,
            brandStrength: 50,
            revenueGrowthRate: 0,
            profitMargin: 0
        });
        const b = makeCompany({
            industry: 'ai_ml',
            productQuality: 50,
            brandStrength: 50,
            revenueGrowthRate: 0,
            profitMargin: 0
        });
        expect(CorporateCalculator.computeCompetitivenessScore(a)).toBe(
            CorporateCalculator.computeCompetitivenessScore(b)
        );
        expect(CorporateCalculator.computeCompetitivenessScore(a, makeMacro())).toBe(
            CorporateCalculator.computeCompetitivenessScore(b, makeMacro())
        );
    });

    it('returns higher score for higher product quality', () => {
        const low = makeCompany({ industry: 'ai_ml', productQuality: 10, brandStrength: 50 });
        const high = makeCompany({ industry: 'ai_ml', productQuality: 90, brandStrength: 50 });
        expect(CorporateCalculator.computeCompetitivenessScore(high)).toBeGreaterThan(
            CorporateCalculator.computeCompetitivenessScore(low)
        );
    });

    it('returns higher score for higher brand strength', () => {
        const low = makeCompany({ industry: 'ai_ml', productQuality: 50, brandStrength: 10 });
        const high = makeCompany({ industry: 'ai_ml', productQuality: 50, brandStrength: 90 });
        expect(CorporateCalculator.computeCompetitivenessScore(high)).toBeGreaterThan(
            CorporateCalculator.computeCompetitivenessScore(low)
        );
    });

    it('returns higher score for higher revenue growth', () => {
        const low = makeCompany({ industry: 'ai_ml', revenueGrowthRate: -0.2 });
        const high = makeCompany({ industry: 'ai_ml', revenueGrowthRate: 0.5 });
        expect(CorporateCalculator.computeCompetitivenessScore(high)).toBeGreaterThan(
            CorporateCalculator.computeCompetitivenessScore(low)
        );
    });

    it('returns strictly positive score', () => {
        const c = makeCompany({ industry: 'ai_ml', productQuality: 0, brandStrength: 0, revenueGrowthRate: -0.5 });
        expect(CorporateCalculator.computeCompetitivenessScore(c)).toBeGreaterThanOrEqual(0.01);
    });
});

describe('CorporateCalculator.redistributeMarketShareByIndustry', () => {
    it('single company competes with rest of market and gets at most cap', () => {
        const c = makeCompany({ industry: 'ai_ml', marketShare: 0.01 });
        const map = new Map<string, Company>([['c1', c]]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(c.marketShare).toBeGreaterThan(0);
        expect(c.marketShare).toBeLessThanOrEqual(MARKET_SHARE_BASE_CAP_PERCENT + 1);
    });

    it('splits player portion between two equal companies roughly 50-50', () => {
        const a = makeCompany({ id: 'a', industry: 'ai_ml', marketShare: 0.01, productQuality: 50, brandStrength: 50 });
        const b = makeCompany({ id: 'b', industry: 'ai_ml', marketShare: 0.01, productQuality: 50, brandStrength: 50 });
        const map = new Map<string, Company>([
            ['a', a],
            ['b', b]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        const total = a.marketShare + b.marketShare;
        expect(total).toBeLessThan(100);
        expect(total).toBeGreaterThan(0);
        const ratioA = a.marketShare / total;
        expect(ratioA).toBeGreaterThanOrEqual(0.4);
        expect(ratioA).toBeLessThanOrEqual(0.6);
    });

    it('gives higher share to higher score company, respecting cap', () => {
        const strong = makeCompany({
            id: 'strong',
            industry: 'finance',
            marketShare: 10,
            productQuality: 90,
            brandStrength: 90,
            revenueGrowthRate: 0.2
        });
        const weak = makeCompany({
            id: 'weak',
            industry: 'finance',
            marketShare: 10,
            productQuality: 30,
            brandStrength: 30,
            revenueGrowthRate: -0.1
        });
        const map = new Map<string, Company>([
            ['strong', strong],
            ['weak', weak]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        const total = strong.marketShare + weak.marketShare;
        expect(total).toBeLessThan(100);
        expect(strong.marketShare).toBeGreaterThanOrEqual(weak.marketShare);
        expect(strong.marketShare).toBeLessThanOrEqual(MARKET_SHARE_BASE_CAP_PERCENT + 1);
    });

    it('enforces floor so no active company goes below 0.01%', () => {
        const dominant = makeCompany({
            id: 'dom',
            industry: 'defense',
            marketShare: 80,
            productQuality: 99,
            brandStrength: 99,
            revenueGrowthRate: 0.5
        });
        const weak = makeCompany({
            id: 'w',
            industry: 'defense',
            marketShare: 20,
            productQuality: 1,
            brandStrength: 1,
            revenueGrowthRate: -0.5
        });
        const map = new Map<string, Company>([
            ['dom', dominant],
            ['w', weak]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(weak.marketShare).toBeGreaterThanOrEqual(MARKET_SHARE_FLOOR_PERCENT);
        const total = dominant.marketShare + weak.marketShare;
        expect(total).toBeLessThan(100);
        expect(total).toBeGreaterThan(0);
    });

    it('skips bankrupt companies', () => {
        const active = makeCompany({ id: 'a', industry: 'biotech', marketShare: 0.01 });
        const bankrupt = makeCompany({ id: 'b', industry: 'biotech', marketShare: 50, status: 'bankrupt' });
        const map = new Map<string, Company>([
            ['a', active],
            ['b', bankrupt]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(active.marketShare).toBeLessThan(100);
        expect(active.marketShare).toBeGreaterThan(0);
        expect(bankrupt.marketShare).toBe(50);
    });

    it('uses lower target cap in highly regulated industry', () => {
        const macro = makeMacro({ ai_ml: 1.0 });
        const a = makeCompany({ id: 'a', industry: 'ai_ml', marketShare: 5, productQuality: 80, brandStrength: 80 });
        const b = makeCompany({ id: 'b', industry: 'ai_ml', marketShare: 5, productQuality: 20, brandStrength: 20 });
        const map = new Map<string, Company>([
            ['a', a],
            ['b', b]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map, macro);
        expect(a.marketShare + b.marketShare).toBeLessThan(100);
        expect(a.marketShare).toBeGreaterThanOrEqual(b.marketShare);
    });

    it('single new entrant stays small when rest of market dominates', () => {
        const c = makeCompany({ industry: 'ai_ml', marketShare: 0.01, productQuality: 50, brandStrength: 50 });
        const map = new Map<string, Company>([['c1', c]]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(c.marketShare).toBeLessThanOrEqual(5);
        expect(c.marketShare).toBeGreaterThanOrEqual(MARKET_SHARE_FLOOR_PERCENT);
    });

    it('normalizes when active player shares sum above 100% before competing', () => {
        const a = makeCompany({
            id: 'a',
            industry: 'consumer_tech',
            marketShare: 70,
            productQuality: 50,
            brandStrength: 50
        });
        const b = makeCompany({
            id: 'b',
            industry: 'consumer_tech',
            marketShare: 50,
            productQuality: 50,
            brandStrength: 50
        });
        const map = new Map<string, Company>([
            ['a', a],
            ['b', b]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        const total = a.marketShare + b.marketShare;
        expect(total).toBeGreaterThan(0);
        expect(total).toBeLessThan(100);
    });
});
