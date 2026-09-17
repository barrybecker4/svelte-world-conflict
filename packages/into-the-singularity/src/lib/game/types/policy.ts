// Policy decision type definitions

import type { Industry } from './core';

export interface PolicyRequirement {
    decisionId: string;
    value: 'yes' | 'no';
}

/** Macro state gates for when a policy question becomes eligible (in addition to milestone + decision requirements). */
export interface PolicyMacroRequirement {
    field: 'fiatConfidence';
    /** Question is hidden until macro[field] is strictly below this value. */
    below: number;
}

export type PolicyEffectType = 'macro_delta' | 'macro_absolute';

export interface PolicyEffectDescriptor {
    macroField: string;
    type: PolicyEffectType;
    value: number;
    description: string;
    /**
     * When set, this value is the anti-tech drag score for this effect (before decision-level cap/scale).
     * Ignores registry inference and `antiTechWeight`. Use ≥0; negative values are treated as 0.
     */
    antiTechDrag?: number;
    /**
     * When set (and `antiTechDrag` is not), multiplies the registry default score from `macroField` / `type` / `value`.
     */
    antiTechWeight?: number;
}

/** Industry TAM multiplier applied when this policy outcome is resolved. Stacks with event modifiers. */
export interface PolicyIndustryTamEffect {
    target: Industry;
    factor: number;
}

/** Optional hints for policy scenario presets: which branch is “pro-crypto” / “fast-tech”. */
export interface PolicyQuestionScenarioAxes {
    cryptoPro?: 'yes' | 'no';
    techPro?: 'yes' | 'no';
    /** When set, `hybrid-anchor` preset resolves to this outcome; `full-btc-schedule` inverts it. */
    hybridAnchorOutcome?: 'yes' | 'no';
}

export interface PolicyQuestion {
    id: string;
    milestoneId: string;
    questionText: string;
    baseProbability: number;
    requirements: PolicyRequirement[];
    /** Optional macro gates (e.g. fiat confidence must fall before the question appears). */
    macroRequirements?: PolicyMacroRequirement[];
    effectsYes: PolicyEffectDescriptor[];
    effectsNo: PolicyEffectDescriptor[];
    /** When set, preset scenarios can auto-resolve this question without a vote modal. */
    scenarioAxes?: PolicyQuestionScenarioAxes;
    /** Industry TAM multipliers applied when outcome is yes (multiplicative on macro.industryTAMModifiers). */
    industryTamEffectsYes?: PolicyIndustryTamEffect[];
    /** Industry TAM multipliers applied when outcome is no. */
    industryTamEffectsNo?: PolicyIndustryTamEffect[];
    /** Industries that benefit from a yes vote (for consequences UI). */
    industryBenefitYes?: Industry[];
    /** Industries that benefit from a no vote (for consequences UI). Suffer from the opposite outcome is derived in the UI. */
    industryBenefitNo?: Industry[];
    consequenceYes?: string;
    consequenceNo?: string;
    /** Tooltip for help icon: context (why the decision is needed) and Downstream consequences. Use \n\n for paragraph breaks. Yes/No outcomes are shown in the dialog body. */
    helpText?: string;
}

export interface PolicyVote {
    vote: 'yes' | 'no' | 'abstain';
    lobbyDollars: number;
}

export interface PolicyDecision {
    questionId: string;
    outcome: 'yes' | 'no';
    effectiveProbability: number;
    resolvedAt: Date;
    votes: Record<string, PolicyVote>;
}

export interface PendingPolicyQuestion {
    question: PolicyQuestion;
    votes: Map<string, PolicyVote>;
    /** Display deadline (e.g. for UI). Derived from voteDeadlineAt when set. */
    deadline: Date;
    /** Real-time vote deadline (Unix ms). When passed, question is resolved. */
    voteDeadlineAt?: number;
    resolved: boolean;
}

export type { PolicyScenarioId } from '../policy/policyScenarios/policyScenarioTypes';
