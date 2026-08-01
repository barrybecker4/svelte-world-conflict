export const TANK_BATTLE_CONSTANTS = {
    MAX_PLAYERS: 6,
    MIN_PLAYERS: 2,

    TICK_RATE_HZ: 20,
    TICK_MS: 50,
    /** Client fire-hold poll interval while space is pressed. */
    INPUT_SEND_INTERVAL_MS: 25,

    TILE_SIZE: 40,
    /** Each map wall tile is split into this many segments per axis (2 = 4 sub-blocks). */
    WALL_SUBTILES: 2,

    TANK_RADIUS: 11,
    /** Distance from tank center to barrel tip — must match drawTank barrel length. */
    BARREL_TIP_OFFSET: 14,
    TANK_MAX_HP: 100,
    BULLET_RADIUS: 4,
    BULLET_MAX_AGE_TICKS: 60,
    /** Minimum ticks between shots (20 Hz → 10 ticks ≈ 0.5s). */
    FIRE_COOLDOWN_TICKS: 10,

    WALL_MAX_HP: 50,

    TANK_ROTATION_SPEED: 0.12,

    COUNTDOWN_SECONDS: 3,

    DEFAULT_MAP_ID: 'arena-classic',

    GAMEPLAY_SETTINGS: {
        BULLET_DAMAGE: { min: 1, max: 20, step: 1, default: 10 },
        TANK_SPEED: { min: 1, max: 10, step: 1, default: 7 },
        BULLET_SPEED: { min: 5, max: 100, step: 5, default: 20 }
    },

    /** Force-finish when all living humans miss room WebSocket presence (pings). */
    IDLE_PRESENCE_TIMEOUT_MS: 30_000,
    /** Force-finish when no human steer/thrust/fire while playing. */
    IDLE_ACTION_TIMEOUT_MS: 40_000,

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,

    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    /** Poll while in the waiting room so creators transition when another player auto-starts the game. */
    WAITING_ROOM_POLL_INTERVAL_MS: 2000
} as const;

export type GamePhase = 'countdown' | 'playing' | 'finished';
