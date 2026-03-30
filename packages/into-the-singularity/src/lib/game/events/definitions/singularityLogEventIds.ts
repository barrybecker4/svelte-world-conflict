/** World-event log rows that surface singularity dialogs via appendSingularityFallbackFromLog. */
export const SINGULARITY_LOG_EVENT_IDS = ['singularity_near', 'singularity'] as const;

export const SINGULARITY_LOG_EVENT_ID_SET = new Set<string>(SINGULARITY_LOG_EVENT_IDS);
