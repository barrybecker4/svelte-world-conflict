import type { Company, Industry, MacroState, WeeklyBudget } from '$lib/game/types';
import { RND_DOLLARS_PER_QUALITY_POINT, MARKETING_DOLLARS_PER_BRAND_POINT } from '$lib/game/constants/gameConstants';
import { getPurchasingPowerMultiplier } from '$lib/game/company/purchasingPower';
import { effectiveBrandGain, effectiveQualityGain } from '$lib/game/company/market/productProgression';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getEngineeringAdequatePercent,
    getManufacturingAdequatePercent,
    getMaxAchievableBrand,
    getMaxAchievableQuality,
    getManufacturingEfficiencyMultiplier,
    getEngineeringEfficiencyMultiplier,
    getMinAdvisable,
    getMarketingPercentThresholdForZeroBrandDecay,
    getSpendingEffectivenessMultiplier
} from '$lib/game/constants/industryBudgetPreferences';
import type { BudgetPercentages } from '$lib/game/constants/budget/preferences';
import { calculateBudgetAllocationEfficiency } from '$lib/game/constants/budget/efficiency';
import { getWeeklyBrandDecay, getWeeklyQualityDecay } from '$lib/game/weekly/brandQualityDecay';
import {
    SAFETY_SCORE_INCREMENT_PER_DOLLAR,
    SAFETY_SCORE_MAX,
    SAFETY_SCORE_WEEKLY_DECAY_RATE,
    safetyIncidentSeverityMultiplier
} from '$lib/game/company/safetyResearch';

const FINITE_DELTA_PERCENT = 0.5;
const FINITE_DELTA_SAFETY_SHARE = 1;
const FLAT_EPS_FLOW = 1e-7;
const FLAT_EPS_EFF = 1e-6;

/** Below this normalized magnitude, the UI shows a neutral gray dot instead of a directional arrow. */
export const IMPACT_DISPLAY_NEGLIGIBLE_MAGNITUDE01 = 0.022;

export type DiscretionarySliderId = 'rd' | 'marketing' | 'engineering' | 'manufacturing' | 'rdSafetyShare';

/** Sliders included in {@link computeCumulativeMarginalImpacts} (sum of per-slider +δ finite differences). */
export const CUMULATIVE_MARGINAL_SLIDERS: readonly DiscretionarySliderId[] = [
    'rd',
    'rdSafetyShare',
    'marketing',
    'engineering',
    'manufacturing'
] as const;

export type AllocationImpactMetricId =
    | 'qualityNet'
    | 'brandNet'
    | 'engineeringEfficiency'
    | 'manufacturingEfficiency'
    | 'budgetEfficiency'
    | 'safetyScoreDelta'
    | 'incidentSeverity';

export type AllocationFlowSnapshot = {
    qualityFromRd: number;
    qualityFromEng: number;
    qualityFromMfg: number;
    qualityDecay: number;
    qualityNet: number;
    brandFromMkt: number;
    brandFromMfg: number;
    brandDecay: number;
    brandNet: number;
    safetyScoreDelta: number;
    safetyScoreAfter: number;
    engineeringEfficiencyMult: number;
    manufacturingEfficiencyMult: number;
    budgetAllocationEfficiency: number;
    incidentSeverity: number;
    maxAchievableQuality: number;
    maxAchievableBrand: number;
};

export type ImpactArrow = {
    delta: number;
    direction: 'up' | 'down' | 'flat';
    magnitude01: number;
};

export const ALLOCATION_IMPACT_METRICS: readonly {
    id: AllocationImpactMetricId;
    label: string;
    /** When true, decreasing values are favorable (green down). */
    lowerIsBetter: boolean;
}[] = [
    { id: 'qualityNet', label: 'Product quality (weekly net)', lowerIsBetter: false },
    { id: 'brandNet', label: 'Brand strength (weekly net)', lowerIsBetter: false },
    { id: 'engineeringEfficiency', label: 'Engineering efficiency', lowerIsBetter: false },
    { id: 'manufacturingEfficiency', label: 'Manufacturing efficiency', lowerIsBetter: false },
    { id: 'budgetEfficiency', label: 'Budget efficiency', lowerIsBetter: false },
    { id: 'safetyScoreDelta', label: 'Safety score (weekly)', lowerIsBetter: false },
    { id: 'incidentSeverity', label: 'AI incident severity', lowerIsBetter: true }
];

function normalizeFourBucketPercents(budget: WeeklyBudget): WeeklyBudget {
    const allocated =
        budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent;
    if (allocated <= 100) return budget;
    const scale = 100 / allocated;
    return {
        ...budget,
        rdPercent: budget.rdPercent * scale,
        marketingPercent: budget.marketingPercent * scale,
        engineeringPercent: budget.engineeringPercent * scale,
        manufacturingPercent: budget.manufacturingPercent * scale
    };
}

function clampSafetyShare(raw: number | undefined): number {
    return Math.max(0, Math.min(100, raw ?? 0));
}

function mergeWeeklyBudget(company: Company, patch: Partial<WeeklyBudget>): WeeklyBudget {
    return {
        ...company.weeklyBudget,
        ...patch
    };
}

function companyWithWeeklyBudget(company: Company, weeklyBudget: WeeklyBudget): Company {
    return {
        ...company,
        weeklyBudget
    };
}

function adjustedDollarsPerPoint(base: number, macro: MacroState | undefined): number {
    if (macro == null) return base;
    return base * getPurchasingPowerMultiplier(macro);
}

function budgetPercents(b: WeeklyBudget): BudgetPercentages {
    return {
        rdPercent: b.rdPercent,
        marketingPercent: b.marketingPercent,
        engineeringPercent: b.engineeringPercent,
        manufacturingPercent: b.manufacturingPercent
    };
}

function computeSafetyScoreWeeklyDelta(safetyScore: number | undefined, weeklyRDSafety: number): number {
    const prev = Number.isFinite(safetyScore) ? (safetyScore as number) : 0;
    const decayed = prev * (1 - SAFETY_SCORE_WEEKLY_DECAY_RATE);
    const safeSpend = Number.isFinite(weeklyRDSafety) && weeklyRDSafety > 0 ? weeklyRDSafety : 0;
    const increment = safeSpend * SAFETY_SCORE_INCREMENT_PER_DOLLAR;
    const next = Math.max(0, Math.min(SAFETY_SCORE_MAX, decayed + increment));
    return next - prev;
}

function safetyScoreAfterWeekly(safetyScore: number | undefined, weeklyRDSafety: number): number {
    const prev = Number.isFinite(safetyScore) ? (safetyScore as number) : 0;
    const decayed = prev * (1 - SAFETY_SCORE_WEEKLY_DECAY_RATE);
    const safeSpend = Number.isFinite(weeklyRDSafety) && weeklyRDSafety > 0 ? weeklyRDSafety : 0;
    const increment = safeSpend * SAFETY_SCORE_INCREMENT_PER_DOLLAR;
    return Math.max(0, Math.min(SAFETY_SCORE_MAX, decayed + increment));
}

/**
 * Weekly flows aligned with `processOneCompanyWeekly` in WeeklyUpdateProcessor (linearized net quality/brand).
 */
export function computeAllocationFlowSnapshot(
    company: Company,
    macro: MacroState | undefined,
    discretionaryDollars: number,
    budgetInput: WeeklyBudget
): AllocationFlowSnapshot {
    const budget = normalizeFourBucketPercents(budgetInput);
    const industry = company.industry;
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];

    const disc = Math.max(0, discretionaryDollars);
    const weeklyRD = disc * (budget.rdPercent / 100);
    const safetyShare = clampSafetyShare(budget.rdSafetyShare) / 100;
    const weeklyRDSafety = weeklyRD * safetyShare;
    const weeklyRDCapability = weeklyRD - weeklyRDSafety;

    const rdMin = getMinAdvisable(prefs.rdGuidance, prefs.rdMin ?? 10);
    const rdEffectiveness = getSpendingEffectivenessMultiplier(budget.rdPercent, rdMin);
    const dollarsPerQualityPoint = adjustedDollarsPerPoint(RND_DOLLARS_PER_QUALITY_POINT, macro);
    const rawRdQuality =
        weeklyRDCapability > 0 && dollarsPerQualityPoint > 0
            ? (weeklyRDCapability * rdEffectiveness) / dollarsPerQualityPoint
            : 0;

    const weeklyMarketing = disc * (budget.marketingPercent / 100);
    const mktMin = getMinAdvisable(prefs.marketingGuidance, 5);
    const mktEffectiveness = getSpendingEffectivenessMultiplier(budget.marketingPercent, mktMin);
    const dollarsPerBrandPoint = adjustedDollarsPerPoint(MARKETING_DOLLARS_PER_BRAND_POINT, macro);
    const adjustedMarketingSpend = weeklyMarketing * mktEffectiveness;
    const rawBrandFromMkt =
        adjustedMarketingSpend > 0 && dollarsPerBrandPoint > 0 ? adjustedMarketingSpend / dollarsPerBrandPoint : 0;

    const weeklyEngineering = disc * (budget.engineeringPercent / 100);
    const engAdequate = getEngineeringAdequatePercent(prefs);
    const engEffectiveness = getSpendingEffectivenessMultiplier(budget.engineeringPercent, engAdequate);
    const rawQualFromEng =
        weeklyEngineering > 0 ? (weeklyEngineering / 1_000_000) * 0.8 * engEffectiveness : 0;

    const weeklyManufacturing = disc * (budget.manufacturingPercent / 100);
    const mfgAdequate = getManufacturingAdequatePercent(prefs);
    const mfgEffectiveness = getSpendingEffectivenessMultiplier(budget.manufacturingPercent, mfgAdequate);
    const rawQualFromMfg =
        weeklyManufacturing > 0 ? (weeklyManufacturing / 1_000_000) * 0.5 * mfgEffectiveness : 0;
    const rawBrandFromMfg =
        weeklyManufacturing > 0 ? (weeklyManufacturing / 1_000_000) * 0.3 * mfgEffectiveness : 0;

    const q = company.productQuality;
    const b = company.brandStrength;
    const qualityFromRd = effectiveQualityGain(q, rawRdQuality);
    const qualityFromEng = effectiveQualityGain(q, rawQualFromEng);
    const qualityFromMfg = effectiveQualityGain(q, rawQualFromMfg);
    const brandFromMkt = effectiveBrandGain(b, rawBrandFromMkt);
    const brandFromMfg = effectiveBrandGain(b, rawBrandFromMfg);

    const cDecay = companyWithWeeklyBudget(company, mergeWeeklyBudget(company, budget));
    const qualityDecay = getWeeklyQualityDecay(cDecay);
    const brandDecay = getWeeklyBrandDecay(cDecay);

    const qualityNet = qualityFromRd + qualityFromEng + qualityFromMfg - qualityDecay;
    const brandNet = brandFromMkt + brandFromMfg - brandDecay;

    const safetyScoreDelta = computeSafetyScoreWeeklyDelta(company.safetyScore, weeklyRDSafety);
    const safetyScoreAfter = safetyScoreAfterWeekly(company.safetyScore, weeklyRDSafety);

    const engineeringEfficiencyMult = getEngineeringEfficiencyMultiplier(industry, budget.engineeringPercent);
    const manufacturingEfficiencyMult = getManufacturingEfficiencyMultiplier(industry, budget.manufacturingPercent);
    const budgetAllocationEfficiency = calculateBudgetAllocationEfficiency(budgetPercents(budget), industry);
    const incidentSeverity = safetyIncidentSeverityMultiplier(safetyScoreAfter);

    const maxAchievableQuality = getMaxAchievableQuality(budgetPercents(budget), industry);
    const maxAchievableBrand = getMaxAchievableBrand(budgetPercents(budget), industry);

    return {
        qualityFromRd,
        qualityFromEng,
        qualityFromMfg,
        qualityDecay,
        qualityNet,
        brandFromMkt,
        brandFromMfg,
        brandDecay,
        brandNet,
        safetyScoreDelta,
        safetyScoreAfter,
        engineeringEfficiencyMult,
        manufacturingEfficiencyMult,
        budgetAllocationEfficiency,
        incidentSeverity,
        maxAchievableQuality,
        maxAchievableBrand
    };
}

function snapshotMetric(snapshot: AllocationFlowSnapshot, id: AllocationImpactMetricId): number {
    switch (id) {
        case 'qualityNet':
            return snapshot.qualityNet;
        case 'brandNet':
            return snapshot.brandNet;
        case 'engineeringEfficiency':
            return snapshot.engineeringEfficiencyMult;
        case 'manufacturingEfficiency':
            return snapshot.manufacturingEfficiencyMult;
        case 'budgetEfficiency':
            return snapshot.budgetAllocationEfficiency;
        case 'safetyScoreDelta':
            return snapshot.safetyScoreDelta;
        case 'incidentSeverity':
            return snapshot.incidentSeverity;
        default: {
            const _x: never = id;
            return _x;
        }
    }
}

function favorableDirection(
    rawDelta: number,
    lowerIsBetter: boolean,
    flatEps: number
): 'up' | 'down' | 'flat' {
    const effective = lowerIsBetter ? -rawDelta : rawDelta;
    if (Math.abs(effective) < flatEps) {
        return 'flat';
    }
    return effective > 0 ? 'up' : 'down';
}

function magnitudeForMetric(id: AllocationImpactMetricId, rawDelta: number, base: number): number {
    const abs = Math.abs(rawDelta);
    switch (id) {
        case 'qualityNet':
        case 'brandNet':
            return Math.min(1, abs / (Math.abs(base) + 0.02));
        case 'safetyScoreDelta': {
            /** Score ticks are tiny absolute numbers; denom matches visible motion when safety share moves. */
            const denom = Math.max(6e-6, Math.abs(base) * 0.12 + 4e-6);
            return Math.min(1, abs / denom);
        }
        case 'incidentSeverity': {
            const denom = Math.max(8e-7, Math.abs(base) * 0.03 + 4e-5);
            return Math.min(1, abs / denom);
        }
        case 'engineeringEfficiency':
        case 'manufacturingEfficiency':
        case 'budgetEfficiency':
            return Math.min(1, abs / 0.08);
        default: {
            const _x: never = id;
            return _x;
        }
    }
}

function impactArrowFromRawDelta(
    id: AllocationImpactMetricId,
    rawDelta: number,
    baseMetricValue: number
): ImpactArrow {
    const def = ALLOCATION_IMPACT_METRICS.find((m) => m.id === id)!;
    const flatEps = id === 'incidentSeverity' || id === 'engineeringEfficiency' || id === 'manufacturingEfficiency'
        ? FLAT_EPS_EFF
        : FLAT_EPS_FLOW;
    const direction = favorableDirection(rawDelta, def.lowerIsBetter, flatEps);
    return {
        delta: rawDelta,
        direction,
        magnitude01: direction === 'flat' ? 0 : magnitudeForMetric(id, rawDelta, baseMetricValue)
    };
}

function computeImpactArrowForPair(
    id: AllocationImpactMetricId,
    baseSnapshot: AllocationFlowSnapshot,
    perturbedSnapshot: AllocationFlowSnapshot
): ImpactArrow {
    const base = snapshotMetric(baseSnapshot, id);
    const next = snapshotMetric(perturbedSnapshot, id);
    return impactArrowFromRawDelta(id, next - base, base);
}

/**
 * When an allocation is *below* the same industry floors the sim uses for decay and efficiency curves,
 * marginal "+δ from here" looks like a huge *improvement* (green). Players expect **red** = "this line is
 * too low / hurting outcomes". Replace cumulative arrows for the paired metrics in that case.
 */
function applyUnderallocationStrainOverrides(
    out: Record<AllocationImpactMetricId, ImpactArrow>,
    budget: WeeklyBudget,
    baseSnapshot: AllocationFlowSnapshot,
    industry: Industry
): void {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];

    const mkt = budget.marketingPercent;
    const brandFloor = getMarketingPercentThresholdForZeroBrandDecay(industry);
    if (mkt < brandFloor - 1e-9) {
        const strain = (brandFloor - mkt) / brandFloor;
        out.brandNet = impactArrowFromRawDelta('brandNet', -strain, baseSnapshot.brandNet);
    }

    const engAdeq = getEngineeringAdequatePercent(prefs);
    if (budget.engineeringPercent < engAdeq - 1e-9) {
        const strain = (engAdeq - budget.engineeringPercent) / engAdeq;
        out.engineeringEfficiency = impactArrowFromRawDelta(
            'engineeringEfficiency',
            -strain,
            baseSnapshot.engineeringEfficiencyMult
        );
    }

    const mfgAdeq = getManufacturingAdequatePercent(prefs);
    if (budget.manufacturingPercent < mfgAdeq - 1e-9) {
        const strain = (mfgAdeq - budget.manufacturingPercent) / mfgAdeq;
        out.manufacturingEfficiency = impactArrowFromRawDelta(
            'manufacturingEfficiency',
            -strain,
            baseSnapshot.manufacturingEfficiencyMult
        );
    }
}

function smoothstep01(t: number): number {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
}

/** Strain signal fades to 0 by this safety-share % so it does not fight cumulative forever. */
const SAFETY_SHARE_STRAIN_ENVELOPE_END_PERCENT = 18;

/**
 * Weight on **cumulative** marginal (vs strain) rises smoothly so there is no cliff at a single %.
 * tunedStart..tunedEnd ≈ "mostly strain" → "mostly cumulative".
 */
function safetyShareCumulativeBlendWeight(share: number): number {
    const tunedStart = 3.5;
    const tunedEnd = 15;
    if (share <= tunedStart) return 0;
    if (share >= tunedEnd) return 1;
    return smoothstep01((share - tunedStart) / (tunedEnd - tunedStart));
}

function safetyShareStrainEnvelope01(share: number): number {
    if (share <= 0) return 1;
    if (share >= SAFETY_SHARE_STRAIN_ENVELOPE_END_PERCENT) return 0;
    return 1 - share / SAFETY_SHARE_STRAIN_ENVELOPE_END_PERCENT;
}

/**
 * Blends a **strain** signal (low safety share while R&D is funded misreads as huge marginal green) with the
 * normal cumulative marginal deltas. Uses smooth weights so arrow color/size changes gradually with the slider.
 */
function blendSafetyShareIndicators(
    out: Record<AllocationImpactMetricId, ImpactArrow>,
    budget: WeeklyBudget,
    baseSnapshot: AllocationFlowSnapshot
): void {
    if (budget.rdPercent <= 1e-9) return;

    const share = budget.rdSafetyShare ?? 0;
    const w = safetyShareCumulativeBlendWeight(share);
    const env = safetyShareStrainEnvelope01(share);
    const dStrainSafe = -env;
    const dStrainInc = env * 0.18;

    const cumDeltaSafe = out.safetyScoreDelta.delta;
    const cumDeltaInc = out.incidentSeverity.delta;
    const blendedSafe = (1 - w) * dStrainSafe + w * cumDeltaSafe;
    const blendedInc = (1 - w) * dStrainInc + w * cumDeltaInc;

    out.safetyScoreDelta = impactArrowFromRawDelta(
        'safetyScoreDelta',
        blendedSafe,
        baseSnapshot.safetyScoreDelta
    );
    out.incidentSeverity = impactArrowFromRawDelta(
        'incidentSeverity',
        blendedInc,
        baseSnapshot.incidentSeverity
    );
}

function perturbBudget(budget: WeeklyBudget, slider: DiscretionarySliderId): WeeklyBudget {
    const b = { ...budget };
    switch (slider) {
        case 'rd':
            b.rdPercent = b.rdPercent + FINITE_DELTA_PERCENT;
            break;
        case 'marketing':
            b.marketingPercent = b.marketingPercent + FINITE_DELTA_PERCENT;
            break;
        case 'engineering':
            b.engineeringPercent = b.engineeringPercent + FINITE_DELTA_PERCENT;
            break;
        case 'manufacturing':
            b.manufacturingPercent = b.manufacturingPercent + FINITE_DELTA_PERCENT;
            break;
        case 'rdSafetyShare':
            b.rdSafetyShare = clampSafetyShare((b.rdSafetyShare ?? 0) + FINITE_DELTA_SAFETY_SHARE);
            break;
        default: {
            const _s: never = slider;
            return _s;
        }
    }
    return normalizeFourBucketPercents(b);
}

export function computeMarginalImpactsForSlider(
    company: Company,
    macro: MacroState | undefined,
    discretionaryDollars: number,
    budget: WeeklyBudget,
    slider: DiscretionarySliderId
): Record<AllocationImpactMetricId, ImpactArrow> {
    const base = computeAllocationFlowSnapshot(company, macro, discretionaryDollars, budget);
    const perturbed = computeAllocationFlowSnapshot(company, macro, discretionaryDollars, perturbBudget(budget, slider));
    const ids = ALLOCATION_IMPACT_METRICS.map((m) => m.id);
    const out = {} as Record<AllocationImpactMetricId, ImpactArrow>;
    for (const id of ids) {
        out[id] = computeImpactArrowForPair(id, base, perturbed);
    }
    return out;
}

/**
 * Sums finite-difference marginal effects from each discretionary control (+δ on that control,
 * with the same four-bucket normalization as the UI). Approximates combined sensitivity of nudging
 * every slider slightly in the favorable direction at once (linear superposition).
 *
 * Brand net and engineering/manufacturing **efficiency** arrows are overridden when that allocation is
 * below the industry floor used in-game (decay / adequate-percent curves): marginal gains from 0% look
 * misleadingly green, so we show strain (red) scaled by how far below the floor you are.
 *
 * **Safety score / AI incident severity** blend a smooth **strain** signal with cumulative marginal when R&D
 * is funded, so low safety share does not read as a huge marginal win; weights ramp smoothly (no hard cutoff).
 */
export function computeCumulativeMarginalImpacts(
    company: Company,
    macro: MacroState | undefined,
    discretionaryDollars: number,
    budget: WeeklyBudget
): Record<AllocationImpactMetricId, ImpactArrow> {
    const base = computeAllocationFlowSnapshot(company, macro, discretionaryDollars, budget);
    const perturbedSnapshots = CUMULATIVE_MARGINAL_SLIDERS.map((slider) =>
        computeAllocationFlowSnapshot(company, macro, discretionaryDollars, perturbBudget(budget, slider))
    );
    const ids = ALLOCATION_IMPACT_METRICS.map((m) => m.id);
    const out = {} as Record<AllocationImpactMetricId, ImpactArrow>;
    for (const id of ids) {
        const baseVal = snapshotMetric(base, id);
        let sumDelta = 0;
        for (const ps of perturbedSnapshots) {
            sumDelta += snapshotMetric(ps, id) - baseVal;
        }
        out[id] = impactArrowFromRawDelta(id, sumDelta, baseVal);
    }
    applyUnderallocationStrainOverrides(out, budget, base, company.industry);
    blendSafetyShareIndicators(out, budget, base);
    return out;
}

export const PREVIEW_FINITE_DELTA_PERCENT = FINITE_DELTA_PERCENT;
export const PREVIEW_FINITE_DELTA_SAFETY_SHARE = FINITE_DELTA_SAFETY_SHARE;
