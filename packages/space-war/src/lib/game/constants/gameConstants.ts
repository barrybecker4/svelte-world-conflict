export const SPACE_WAR_CONSTANTS = {
    MAX_PLAYERS: 6,
    MIN_PLAYERS: 1,

    TICK_RATE_HZ: 20,
    TICK_MS: 50,

    WORLD_WIDTH: 4000,
    WORLD_HEIGHT: 3000,

    SHIP_RADIUS: 12,
    SHIP_NOSE_OFFSET: 14,
    PLANET_RADIUS: 80,
    PLANET_RADIUS_MIN: 20,
    PLANET_RADIUS_MAX: 100,
    PLANET_MIN_SEPARATION: 300,
    PHOTON_RADIUS: 4,
    /** Effective radius for phaser vs ship (wider than hull for playability). */
    PHASER_SHIP_HIT_RADIUS: 18,
    /** Effective radius for phaser vs photon (zero-thickness ray is too harsh at speed). */
    PHASER_PHOTON_HIT_RADIUS: 12,

    TOTAL_ENERGY_CAPACITY: 100,
    POOL_CAPACITY_FLOOR_RATIO: 0.2,
    ENERGY_RECHARGE_PER_SEC: 1,
    THRUST_ENERGY_PER_SEC: 2,
    CLOAK_ENERGY_PER_SEC: 2,
    PHASER_ENERGY_COST: 1,
    PHOTON_ENERGY_COST: 1,
    HYPERSPACE_ENERGY_COST: 8,
    PLANET_SHIELD_DRAIN_PER_SEC: 2,
    PLANET_IMPACT_DEATH_SPEED: 4,

    BASE_PHASER_DAMAGE: 10,
    PHOTON_DAMAGE_MULTIPLIER: 2,
    BASE_GRAVITY_STRENGTH: 8000,

    SHIP_ROTATION_SPEED: 0.09,
    SHIP_FRICTION: 1,

    PHOTON_SPEED: 6,
    PHOTON_MAX_AGE_TICKS: 600,

    HYPERSPACE_OUT_TICKS: 15,
    HYPERSPACE_IN_TICKS: 15,
    RESPAWN_INVULNERABILITY_TICKS: 90,

    COUNTDOWN_SECONDS: 3,

    DEFAULT_PLANET_COUNT: 2,
    DEFAULT_GRAVITY_MULTIPLIER: 1,
    DEFAULT_PHASER_RANGE: 300,
    DEFAULT_RESPAWN_DELAY_SEC: 3,
    DEFAULT_MATCH_MINUTES: 5,

    CONFIG: {
        PLANET_COUNT: { min: 0, max: 10, step: 1, default: 2 },
        WORLD_WIDTH: { min: 900, max: 7000, step: 100, default: 1800 },
        WORLD_HEIGHT: { min: 700, max: 6500, step: 100, default: 1400 },
        GRAVITY_MULTIPLIER: { min: 0.0, max: 2, step: 0.1, default: 0.4 },
        PHASER_RANGE: { min: 100, max: 800, step: 50, default: 300 },
        SHIP_MAX_SPEED: { min: 1, max: 30, step: 1, default: 8 },
        SHIP_THRUST_ACCEL: { min: 0.1, max: 2.0, step: 0.05, default: 0.4 },
        RESPAWN_DELAY_SEC: { min: 1, max: 20, step: 1, default: 3 },
        MATCH_MINUTES: { min: 1, max: 10, step: 1, default: 5 }
    },

    LOW_ENERGY_WARNING_THRESHOLD: 15,
    LOW_SHIELD_WARNING_THRESHOLD: 15,

    /**
     * Soft warn before presence timeout. Background tabs / phone locks throttle pings;
     * warn so players can return before the match can idle-finish.
     */
    IDLE_PRESENCE_WARN_MS: 45_000,
    /**
     * Force-finish only when every human seat misses room WS presence this long.
     * Action idle is not used: coasting / orbiting under momentum sends no control edges.
     */
    IDLE_PRESENCE_TIMEOUT_MS: 90_000,

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,
    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    INPUT_SEND_INTERVAL_MS: 33
} as const;

export type GamePhase = 'countdown' | 'playing' | 'finished';
