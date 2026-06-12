export const TANK_BATTLE_CONSTANTS = {
    MAX_PLAYERS: 6,
    MIN_PLAYERS: 2,

    TICK_RATE_HZ: 20,
    TICK_MS: 50,

    ARENA_WIDTH: 800,
    ARENA_HEIGHT: 600,
    TILE_SIZE: 40,
    /** Each map wall tile is split into this many segments per axis (2 = 4 sub-blocks). */
    WALL_SUBTILES: 2,

    TANK_RADIUS: 14,
    TANK_MAX_HP: 100,
    BULLET_DAMAGE: 25,
    BULLET_RADIUS: 4,
    BULLET_SPEED: 9,
    BULLET_MAX_AGE_TICKS: 60,

    WALL_MAX_HP: 50,
    WALL_BULLET_DAMAGE: 25,

    TANK_ROTATION_SPEED: 0.12,
    TANK_THRUST: 0.35,
    TANK_REVERSE_THRUST: 0.2,
    TANK_FRICTION: 0.92,
    TANK_MAX_SPEED: 5,

    COUNTDOWN_SECONDS: 3,

    DEFAULT_MAP_ID: 'arena-classic',

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,

    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    LOBBY_POLL_INTERVAL_MS: 10000
} as const;

export type GamePhase = 'countdown' | 'playing' | 'finished';
