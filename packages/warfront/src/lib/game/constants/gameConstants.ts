export const WARFRONT_CONSTANTS = {
    MAX_PLAYERS: 8,
    MIN_PLAYERS: 1,

    TICK_RATE_HZ: 10,
    TICK_MS: 100,

    /** Walkability grid cell size in world units (px at zoom 1). */
    CELL_SIZE: 32,

    /** Amphibious units move this fraction of speed while fording water. */
    WATER_SPEED_FACTOR: 0.55,
    /** A* step cost multiplier for water cells (amphibious prefer bridges when comparable). */
    WATER_PATH_COST: 1.8,

    COUNTDOWN_SECONDS: 3,

    /** Per-player unit cap (tunable after profiling). */
    UNIT_CAP: 100,

    /** Starting resources. */
    STARTING_MASS: 200,
    STARTING_ENERGY: 500,
    BASE_MASS_STORAGE: 600,
    BASE_ENERGY_STORAGE: 2000,

    /** Fraction of remaining build value returned when demolishing own units/structures. */
    DEMOLISH_REFUND_RATE: 0.75,

    /** Base trickle income from the HQ (per second). */
    HQ_MASS_INCOME: 1.5,
    HQ_ENERGY_INCOME: 12,

    /** How often (in ticks) idle combat units scan for targets. */
    TARGET_SCAN_INTERVAL_TICKS: 5,

    /** Separation steering. */
    SEPARATION_RADIUS: 22,
    SEPARATION_PUSH: 1.4,
    /** Ticks without movement before clearing a path and repathing. */
    STUCK_REPATH_TICKS: 12,
    /** World units moved in one tick to count as progress (stuck detection). */
    STUCK_MOVE_EPS: 0.5,

    /** How close (world units) to a waypoint counts as reached. */
    WAYPOINT_REACHED_DIST: 14,
    /** How close to a final destination counts as arrived (larger for groups). */
    ARRIVAL_BASE_DIST: 20,

    CONFIG: {
        GAME_SPEED: { min: 0.5, max: 2, step: 0.25, default: 1 },
        UNIT_CAP: { min: 25, max: 1000, step: 25, default: 100 },
        /** Client scorch decal fade; never keeps marks for the whole match. */
        SCORCHED_EARTH_FADE: {
            default: 'never',
            options: ['1m', '5m', 'never'],
            durationMs: { '1m': 60_000, '5m': 300_000, never: null }
        }
    },

    /** Force-finish when no human command-like actions while playing (4 minutes). */
    IDLE_ACTION_TIMEOUT_MS: 240_000,

    STALE_GAME_TIMEOUT_MS: 60 * 60 * 1000,
    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    WAITING_ROOM_POLL_INTERVAL_MS: 2000
} as const;

/** Difficulty for AI commanders added in setup and for open slots filled at Start Anyway. */
export const DEFAULT_AI_DIFFICULTY = 'weak' as const;

export type GamePhase = 'countdown' | 'playing' | 'finished';
