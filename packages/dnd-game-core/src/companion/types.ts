export type CompanionStatus = 'active' | 'dismissed' | 'dead';

export interface CompanionRecord {
    id: string;
    name: string;
    status: CompanionStatus;
    /** Party group this companion shadows for auto-follow. */
    followGroupId: string;
    /** Player-visible discovery fog; never includes full sheet stats. */
    knownFacts: string[];
    visualEntityId?: string;
}

export interface CompanionRoster {
    byId: Record<string, CompanionRecord>;
}
