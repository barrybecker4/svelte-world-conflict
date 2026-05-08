/**
 * Per-game onboarding progress for new player guidance.
 * Stored under a single key; when gameId changes we treat as new game (overwrite).
 */

import { writable } from 'svelte/store';

const ONBOARDING_KEY = 'its_onboarding';

/** Bumped whenever setOnboardingProgress is called so consumers re-read progress. */
export const onboardingProgressVersion = writable(0);

export interface OnboardingProgress {
    gameId: string;
    hasSetFirstBudget: boolean;
    hasSeenFirstTick: boolean;
    /** Successful buy/sell (or equivalent) on the Markets page. */
    hasDoneMarketsAction: boolean;
    hasCompletedFirstPolicyVote: boolean;
    hasSeenFirstBlackSwan: boolean;
    hasCompletedOnboarding: boolean;
}

function defaultProgress(gameId: string): OnboardingProgress {
    return {
        gameId,
        hasSetFirstBudget: false,
        hasSeenFirstTick: false,
        hasDoneMarketsAction: false,
        hasCompletedFirstPolicyVote: false,
        hasSeenFirstBlackSwan: false,
        hasCompletedOnboarding: false
    };
}

function loadRaw(): OnboardingProgress | null {
    try {
        const raw = localStorage.getItem(ONBOARDING_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as OnboardingProgress;
        if (typeof parsed.gameId !== 'string') return null;
        return {
            gameId: parsed.gameId,
            hasSetFirstBudget: Boolean(parsed.hasSetFirstBudget),
            hasSeenFirstTick: Boolean(parsed.hasSeenFirstTick),
            hasDoneMarketsAction: Boolean(parsed.hasDoneMarketsAction),
            hasCompletedFirstPolicyVote: Boolean(parsed.hasCompletedFirstPolicyVote),
            hasSeenFirstBlackSwan: Boolean(parsed.hasSeenFirstBlackSwan),
            hasCompletedOnboarding: Boolean(parsed.hasCompletedOnboarding)
        };
    } catch {
        return null;
    }
}

function save(progress: OnboardingProgress): void {
    try {
        localStorage.setItem(ONBOARDING_KEY, JSON.stringify(progress));
    } catch {
        // ignore quota / private mode
    }
}

/**
 * Get onboarding progress for the current game. If stored gameId differs, returns fresh progress for this gameId.
 */
export function getOnboardingProgress(gameId: string | null): OnboardingProgress {
    if (!gameId) return defaultProgress('');
    const stored = loadRaw();
    if (!stored || stored.gameId !== gameId) {
        return defaultProgress(gameId);
    }
    return stored;
}

/**
 * Update one or more onboarding steps for the given game. Merges with existing progress for that gameId; if gameId changed, starts fresh.
 */
export function setOnboardingProgress(
    gameId: string | null,
    partial: Partial<Omit<OnboardingProgress, 'gameId'>>
): void {
    if (!gameId) return;
    const current = getOnboardingProgress(gameId);
    const next: OnboardingProgress = {
        ...current,
        ...partial
    };
    save(next);
    onboardingProgressVersion.update(v => v + 1);
}
