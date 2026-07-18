export type ForceStatus = 'active' | 'disbanded' | 'destroyed';

export type ForceQuality = 'rabble' | 'militia' | 'trained' | 'elite';

export type ForceMorale = 'breaking' | 'shaken' | 'steady' | 'eager';

export interface ForceRecord {
    id: string;
    label: string;
    status: ForceStatus;
    /** Current headcount (authoritative for bookkeeping / GM prompts). Omitted/hidden on client until count-known. */
    count: number;
    quality?: ForceQuality;
    morale?: ForceMorale;
    /** Party group this force shadows for auto-follow. */
    followGroupId: string;
    /** Player-visible discovery fog. Include `count-known` to reveal exact headcount. */
    knownFacts: string[];
    visualEntityId?: string;
    /** Client display size (band or exact); set by filterGameRecordForSlot. */
    publicSize?: string;
}

export interface ForceRoster {
    byId: Record<string, ForceRecord>;
}
