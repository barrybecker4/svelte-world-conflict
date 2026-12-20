export const SNAKE_CONSTANTS = {
    MAX_PLAYERS: 6,
    MIN_PLAYERS: 1,

    TICK_RATE_HZ: 20,
    TICK_MS: 50,

    COUNTDOWN_SECONDS: 3,
    INTERSTITIAL_SECONDS: 3,
    FADE_SECONDS: 1,

    NECK_GRACE_WIDTHS: 1.5,
    START_LENGTH_WIDTHS: 2,

    BOARD_PRESETS: {
        small: { width: 800, height: 600 },
        medium: { width: 1200, height: 900 },
        large: { width: 1600, height: 1200 }
    },

    CUSTOM_BOARD: {
        width: { min: 400, max: 2400, default: 1200 as number },
        height: { min: 300, max: 1800, default: 900 as number }
    },

    SETTINGS: {
        /** Speed in body-widths per second (1 = one thickness per second). */
        SPEED: { min: 1, max: 30, step: 1, default: 5 },
        THICKNESS: { min: 4, max: 24, step: 1, default: 8 },
        GROWTH_PER_FOOD: { min: 0.1, max: 10, step: 0.1, default: 1 },
        TURN_ANGLE: { min: 10, max: 90, step: 10, default: 90 },
        FOOD_COUNT: { min: 1, max: 50, step: 1, default: 3 },
        TOTAL_ROUNDS: { min: 1, max: 10, step: 1, default: 3 }
    },

    DEFAULT_BOARD_PRESET: 'medium' as const,
    DEFAULT_WRAP: false,
    DEFAULT_HEAD_ON: 'mutual' as const,
    DEFAULT_FOOD_KIND: 'apple' as const,

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,
    ERROR_MESSAGE_TIMEOUT_MS: 3000,

    /**
     * Multiplayer: if no elimination and no food growth for this long while ≥2 snakes
     * remain, award the round to the longest living snake (AI corner orbits / mutual
     * avoidance must not hang a match forever).
     */
    STALEMATE_NO_PROGRESS_SECONDS: 90,

    /**
     * Soft warn (`playerAway`) after this many ms without room WS presence.
     * Resign that seat only after IDLE_PRESENCE_TIMEOUT_MS — not the whole match.
     */
    IDLE_PRESENCE_WARN_MS: 45_000,
    /** Resign an absent living human after this many ms without room WS presence (pings). */
    IDLE_PRESENCE_TIMEOUT_MS: 90_000,

    /**
     * After the last room WebSocket for a seat closes, wait this long before resigning.
     * Covers cellular blips, app switch, reload, and brief offline toggles.
     */
    DISCONNECT_RESIGN_GRACE_MS: 45_000
} as const;

export type GamePhase = 'countdown' | 'playing' | 'interstitial' | 'finished';
export type BoardPreset = 'small' | 'medium' | 'large' | 'custom';
/** @deprecated Legacy preset names; clampGameSettings maps these to numeric speed. */
export type SpeedPreset = 'slow' | 'normal' | 'fast';
export type HeadOnMode = 'mutual' | 'longerWins';
export type FoodKind = 'apple' | 'rat';
