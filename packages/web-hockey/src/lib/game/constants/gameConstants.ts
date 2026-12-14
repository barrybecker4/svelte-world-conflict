export const WEB_HOCKEY_CONSTANTS = {
    MAX_PLAYERS: 6,
    MIN_PLAYERS: 2,

    TICK_RATE_HZ: 30,
    TICK_MS: 1000 / 30,
    /** Client mallet sample interval while dragging. */
    INPUT_SEND_INTERVAL_MS: 1000 / 30,
    PHYSICS_SUBSTEPS: 4,

    TABLE_RADIUS: 360,
    /** 2p table: portrait rectangle (goals on short top/bottom ends). */
    RECT_WIDTH: 400,
    RECT_HEIGHT: 720,

    PUCK_RADIUS: 14,
    MALLET_RADIUS: 28,
    GOAL_FRACTION: 0.3,

    PUCK_FRICTION: 0.995,
    /** Per-frame coast factor options (closer to 1 = less drag). Applied as pow(f, dt*60). */
    FRICTION_OPTIONS: [
        { id: 'none', label: 'None', value: 1 },
        { id: 'low', label: 'Low', value: 0.998 },
        { id: 'normal', label: 'Normal', value: 0.995 },
        { id: 'high', label: 'High', value: 0.985 }
    ] as const,
    DEFAULT_FRICTION: 'normal' as const,
    WALL_RESTITUTION: 0.92,
    MAX_PUCK_SPEED: 900,
    /** Cap on mallet speed used for contact (also when a sample jumps the mallet a long way). */
    MAX_MALLET_SPEED: 900,
    /** Mild separating contacts still register as Mallet hits. */
    MALLET_CONTACT_CLOSING_TOLERANCE: -20,
    /** Closing speed below this skips Mallet SFX. */
    MALLET_SFX_MIN_CLOSING: 40,
    /** Wall impact below this skips wall SFX. */
    WALL_SFX_MIN: 35,
    /** Impact speed that maps to full SFX volume. */
    SFX_FULL_IMPACT_SPEED: 520,
    FACEOFF_DRIFT_SPEED: 40,
    FACEOFF_FREEZE_SECONDS: 1,
    COUNTDOWN_SECONDS: 3,

    SCORE_TO_OPTIONS: [3, 5, 7, 9, 11] as const,
    DEFAULT_SCORE_TO: 7,

    /**
     * Soft warn (`playerAway`) after this many ms without room WS presence.
     * Resign that seat only after IDLE_PRESENCE_TIMEOUT_MS — not the whole match.
     */
    IDLE_PRESENCE_WARN_MS: 45_000,
    /** Resign an absent human after this many ms without room WS presence (pings). */
    IDLE_PRESENCE_TIMEOUT_MS: 90_000,

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,
    ERROR_MESSAGE_TIMEOUT_MS: 3000
} as const;

export type ScoreToOption = (typeof WEB_HOCKEY_CONSTANTS.SCORE_TO_OPTIONS)[number];

export type FrictionOption = (typeof WEB_HOCKEY_CONSTANTS.FRICTION_OPTIONS)[number]['id'];

export type GamePhase = 'countdown' | 'faceoff' | 'playing' | 'finished';

export function frictionValue(option: FrictionOption | undefined | null): number {
    if (!option) return WEB_HOCKEY_CONSTANTS.PUCK_FRICTION;
    const found = WEB_HOCKEY_CONSTANTS.FRICTION_OPTIONS.find(o => o.id === option);
    return found?.value ?? WEB_HOCKEY_CONSTANTS.PUCK_FRICTION;
}

export function isFrictionOption(value: unknown): value is FrictionOption {
    return WEB_HOCKEY_CONSTANTS.FRICTION_OPTIONS.some(o => o.id === value);
}
