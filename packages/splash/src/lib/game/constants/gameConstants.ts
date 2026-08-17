export type GamePhase = 'countdown' | 'playing' | 'finished';

export const SPLASH_CONSTANTS = {
    MAX_PLAYERS: 4,
    MIN_PLAYERS: 1,

    TICK_RATE_HZ: 10,
    TICK_MS: 100,

    GRID_N: 80,
    MAX_PARTICLES: 3500,
    GUTTER_CELLS: 2,
    HOLE_RADIUS_CELLS: 4,
    /** Spigot mouth half-width in cells (full width ≈ 5). */
    SPIGOT_HALF_WIDTH_CELLS: 2,
    /** MPM substeps per game tick (dt≈1.5e-4 → ~0.007s sim per 0.1s wall). */
    FIXED_SUBSTEPS: 48,

    EMIT_PER_COLOR_PER_SEC: 70,
    DRAIN_PER_COLOR_PER_SEC: 70,

    POWER_MAX: 100,
    POWER_RECHARGE_PER_SEC: 10,
    BUILD_COST_PER_CELL: 1,
    DESTROY_COST_PER_CELL: 1.25,

    COUNTDOWN_SECONDS: 3,

    DEFAULT_MATCH_MINUTES: 2,

    CONFIG: {
        MATCH_MINUTES: { min: 1, max: 5, step: 1, default: 2 }
    },

    IDLE_PRESENCE_TIMEOUT_MS: 30_000,
    IDLE_ACTION_TIMEOUT_MS: 60_000,

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,
    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    WAITING_ROOM_POLL_INTERVAL_MS: 2000,
    INPUT_SEND_INTERVAL_MS: 50,

    /** Slot colors for fluid (hex). */
    PLAYER_COLORS: ['#51B8FF', '#FF6B6B', '#7CFF6B', '#FFD56B'] as const
} as const;

export type PaintMode = 'build' | 'destroy';
