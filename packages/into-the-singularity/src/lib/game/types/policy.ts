// Policy decision type definitions

export interface PolicyRequirement {
    decisionId: string;
    value: 'yes' | 'no';
}

export type PolicyEffectType = 'macro_delta' | 'macro_absolute';

export interface PolicyEffectDescriptor {
    macroField: string;
    type: PolicyEffectType;
    value: number;
    description: string;
}

export interface PolicyQuestion {
    id: string;
    milestoneId: string;
    questionText: string;
    baseProbability: number;
    requirements: PolicyRequirement[];
    effectsYes: PolicyEffectDescriptor[];
    effectsNo: PolicyEffectDescriptor[];
    consequenceYes?: string;
    consequenceNo?: string;
}

export interface PolicyVote {
    vote: 'yes' | 'no';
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
