/** IANA timezone for anchor slots; defaults to Pacific. */
export const PLAY_WINDOW_DEFAULT_TIMEZONE = 'America/Los_Angeles';

export const PLAY_WINDOW_ACTIVE_DURATION_MS = 30 * 60 * 1000;

/** Daily anchor time in 24h `HH:00` or `HH:30` in the schedule timezone. */
export type PlayWindowSlot = `${number}:${'00' | '30'}` | string;

export interface PlayWindowSchedule {
    /** Anchor timezone; omit to use {@link PLAY_WINDOW_DEFAULT_TIMEZONE}. */
    timezone?: string;
    slots: readonly PlayWindowSlot[];
}

export type PlayWindowPhase = 'between' | 'active';

export interface PlayWindowState {
    phase: PlayWindowPhase;
    /** UTC ms when the relevant anchor starts. */
    anchorAt: number;
    /** UTC ms when the active window ends (anchor + active duration). */
    windowEndsAt: number;
    /** Ms until the next UI boundary (window start if between, window end if active). */
    countdownMs: number;
    /** Index into {@link PlayWindowSchedule.slots} for the relevant anchor. */
    slotIndex: number;
}

/** Stub for threshold-based queue notifications (deferred). */
export interface PlayWindowThresholdHook {
    minPlayers: number;
}
