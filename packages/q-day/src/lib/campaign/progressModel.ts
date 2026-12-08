import { computeStars, isUnlocked, type LevelOutcomeFlags, type StarCount } from './starRules';

export const STORAGE_VERSION = 1;

export interface LevelProgress {
    stars: StarCount;
    completed: boolean;
}

export interface CampaignProgressState {
    version: number;
    levels: Record<number, LevelProgress>;
}

export function emptyProgressState(): CampaignProgressState {
    return { version: STORAGE_VERSION, levels: {} };
}

export function completedSet(state: CampaignProgressState): Set<number> {
    return new Set(
        Object.entries(state.levels)
            .filter(([, progress]) => progress.completed)
            .map(([id]) => Number(id))
    );
}

export function levelUnlocked(state: CampaignProgressState, levelId: number): boolean {
    return isUnlocked(levelId, completedSet(state));
}

export function applyLevelResult(
    state: CampaignProgressState,
    levelId: number,
    flags: LevelOutcomeFlags
): { state: CampaignProgressState; stars: StarCount } {
    const stars = computeStars(flags);
    const previous = state.levels[levelId];
    const nextStars = previous && previous.stars > stars ? previous.stars : stars;
    const nextLevels = {
        ...state.levels,
        [levelId]: {
            stars: nextStars,
            completed: flags.taskComplete || previous?.completed === true
        }
    };
    return {
        stars: nextStars,
        state: { version: state.version, levels: nextLevels }
    };
}
