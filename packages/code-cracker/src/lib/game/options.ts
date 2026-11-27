import {
    clampInt,
    DEFAULT_AI_THINK_DELAY_SECONDS,
    DEFAULT_AUTO_SCORE_SECONDS,
    DEFAULT_COLORS,
    DEFAULT_MAX_GUESSES,
    DEFAULT_POSITIONS,
    MAX_AI_THINK_DELAY_SECONDS,
    MAX_AUTO_SCORE_SECONDS,
    MAX_COLORS,
    MAX_MAX_GUESSES,
    MAX_POSITIONS,
    MIN_AI_THINK_DELAY_SECONDS,
    MIN_AUTO_SCORE_SECONDS,
    MIN_COLORS,
    MIN_MAX_GUESSES,
    MIN_POSITIONS
} from './constants';
import type { GameOptions, ScoringMode } from './types';

export function defaultOptions(): GameOptions {
    return {
        positions: DEFAULT_POSITIONS,
        numColors: DEFAULT_COLORS,
        scoringMode: 'traditional',
        consistencyCheck: false,
        maxGuesses: DEFAULT_MAX_GUESSES,
        autoScoreSeconds: DEFAULT_AUTO_SCORE_SECONDS,
        aiThinkDelaySeconds: DEFAULT_AI_THINK_DELAY_SECONDS
    };
}

export function normalizeOptions(raw: Partial<GameOptions> | null | undefined): GameOptions {
    const base = defaultOptions();
    if (!raw) return base;
    const scoringMode: ScoringMode =
        raw.scoringMode === 'easy' || raw.scoringMode === 'traditional'
            ? raw.scoringMode
            : base.scoringMode;
    return {
        positions: clampInt(raw.positions ?? base.positions, MIN_POSITIONS, MAX_POSITIONS),
        numColors: clampInt(raw.numColors ?? base.numColors, MIN_COLORS, MAX_COLORS),
        scoringMode,
        consistencyCheck: raw.consistencyCheck === true,
        maxGuesses: clampInt(raw.maxGuesses ?? base.maxGuesses, MIN_MAX_GUESSES, MAX_MAX_GUESSES),
        autoScoreSeconds: clampInt(
            raw.autoScoreSeconds ?? base.autoScoreSeconds,
            MIN_AUTO_SCORE_SECONDS,
            MAX_AUTO_SCORE_SECONDS
        ),
        aiThinkDelaySeconds: clampInt(
            raw.aiThinkDelaySeconds ?? base.aiThinkDelaySeconds,
            MIN_AI_THINK_DELAY_SECONDS,
            MAX_AI_THINK_DELAY_SECONDS
        )
    };
}
