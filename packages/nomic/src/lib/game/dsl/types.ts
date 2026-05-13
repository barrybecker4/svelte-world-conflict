/** Discriminated unions for the rule DSL (JSON-serializable). */

export type VotingThreshold = 'majority' | 'unanimous' | 'any';

export type WhenTrigger =
    | { type: 'proposalPassed' }
    | { type: 'proposalFailed' }
    | { type: 'turnOf'; kind: 'player' | 'any'; playerSlotIndex?: number }
    | { type: 'playerReachedPoints'; n: number; comparison: '>=' | '<=' }
    | { type: 'pointsDelta'; direction: 'earn' | 'lose'; minAbsN?: number }
    | { type: 'diceRolled'; faces?: number };

export type WhoSubject =
    | { type: 'proposer' }
    | { type: 'votersFor' }
    | { type: 'votersAgainst' }
    | { type: 'currentPlayer' }
    | { type: 'allExceptSubject'; inner: WhoSubject }
    | { type: 'pointsLeader' }
    | { type: 'pointsTrailer' }
    | { type: 'abovePoints'; n: number }
    | { type: 'belowPoints'; n: number };

export type PointsLockCondition = { type: 'untilProposalPasses' };

export type ThenEffect =
    | { type: 'adjustPoints'; delta: number }
    | { type: 'setPointsLockUntil'; condition: PointsLockCondition }
    | { type: 'clearPointsLock' }
    | { type: 'setTurnOrder'; mode: 'forward' | 'reverse' | 'randomOnce' }
    | { type: 'setVotingThreshold'; threshold: VotingThreshold }
    | { type: 'rollDice'; faces: number };

export interface RuleNode {
    when: WhenTrigger;
    who: WhoSubject;
    then: ThenEffect[];
}

export interface StandingRule {
    id: string;
    title: string;
    mutable: boolean;
    dsl: RuleNode;
}
