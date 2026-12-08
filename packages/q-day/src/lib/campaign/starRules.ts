export type StarCount = 0 | 1 | 2 | 3;

export interface LevelOutcomeFlags {
    /** Finished the interactive task. */
    taskComplete: boolean;
    /** Attacker round finished (forged or blocked as designed). */
    attackerSeen: boolean;
    /** Quiz answered correctly. */
    quizCorrect: boolean;
    /** Level-specific bonus (careful restore, rejection on, good match rate, etc.). */
    bonus: boolean;
}

/** Map outcome flags to 1–3 stars (0 only if the level was not completed). */
export function computeStars(flags: LevelOutcomeFlags): StarCount {
    if (!flags.taskComplete) return 0;
    let stars = 1;
    if (flags.attackerSeen) stars += 1;
    if (flags.quizCorrect || flags.bonus) stars += 1;
    if (stars > 3) return 3;
    return stars as StarCount;
}

export function isUnlocked(levelId: number, completed: ReadonlySet<number>): boolean {
    if (levelId <= 0) return true;
    return completed.has(levelId - 1);
}
