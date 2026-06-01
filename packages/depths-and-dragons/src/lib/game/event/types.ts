export type EventKind = 'combat' | 'discovery' | 'social' | 'travel' | 'loot';

export interface GameEvent {
    t: number;
    kind: EventKind;
    text: string;
    actors: string[];
    /** Party chat thread when the event occurred (defaults to main for legacy saves). */
    threadId?: string;
}

export interface EventLog {
    compressedSummary: string;
    /** Per-thread compressed history while the party is split. */
    threadSummaries?: Record<string, string>;
    recentEvents: GameEvent[];
}
