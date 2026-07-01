/** Minimal shape needed to compute which players took part in a stat bucket. */
export interface PlayerHistoryStat {
    startedPlayerNames?: string[];
    uniquePlayerNames?: string[];
}

/**
 * Merges "started" and "completed" player name lists into one deduped,
 * alphabetically sorted list. Works for stats that only track
 * `uniquePlayerNames` too (games without a `startedPlayerNames` field).
 */
export function whoPlayedNames(stat: PlayerHistoryStat): string[] {
    const started = stat.startedPlayerNames ?? [];
    const fromCompleted = stat.uniquePlayerNames ?? [];
    const merged = new Set<string>([...started, ...fromCompleted]);
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
}
