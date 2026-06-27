export const TANK_BATTLE_CONSTANTS = {
    MAX_PLAYERS: 6,
    MIN_PLAYERS: 2,

    TICK_RATE_HZ: 20,
    TICK_MS: 50,
    /** Safety resync: force a gameUpdate broadcast at least this often even if nothing non-positional changed. */
    EVENT_RESYNC_INTERVAL_MS: 1000,
    /** Client fire-hold poll interval while space is pressed. */
    INPUT_SEND_INTERVAL_MS: 25,

    ARENA_WIDTH: 800,
    ARENA_HEIGHT: 600,
    TILE_SIZE: 40,
    /** Each map wall tile is split into this many segments per axis (2 = 4 sub-blocks). */
    WALL_SUBTILES: 2,

    TANK_RADIUS: 11,
    /** Distance from tank center to barrel tip — must match drawTank barrel length. */
    BARREL_TIP_OFFSET: 14,
    TANK_MAX_HP: 100,
    BULLET_DAMAGE: 25,
    BULLET_RADIUS: 4,
    BULLET_SPEED: 9,
    BULLET_MAX_AGE_TICKS: 60,
    /** Minimum ticks between shots (20 Hz → 10 ticks ≈ 0.5s). */
    FIRE_COOLDOWN_TICKS: 10,

    WALL_MAX_HP: 50,
    WALL_BULLET_DAMAGE: 25,

    TANK_ROTATION_SPEED: 0.12,
    TANK_MOVE_SPEED: 4,
    TANK_REVERSE_SPEED: 2.5,

    COUNTDOWN_SECONDS: 3,

    DEFAULT_MAP_ID: 'arena-classic',

    GAMEPLAY_SETTINGS: {
        BULLET_DAMAGE: { min: 1, max: 20, step: 1, default: 10 },
        TANK_SPEED: { min: 1, max: 10, step: 1, default: 7 },
        BULLET_SPEED: { min: 5, max: 100, step: 5, default: 20 }
    },

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,

    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    LOBBY_POLL_INTERVAL_MS: 10000,
    /** Poll while in the waiting room so creators transition when another player auto-starts the game. */
    WAITING_ROOM_POLL_INTERVAL_MS: 2000
} as const;

export type GamePhase = 'countdown' | 'playing' | 'finished';
