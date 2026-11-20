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
    /** Collision / hit-test radius (gameplay). */
    BULLET_RADIUS: 4,
    /** Drawn tip radius — smaller than collision so the streak reads as a tracer, not a blob. */
    BULLET_DRAW_RADIUS: 2.5,
    /**
     * Motion-streak length as a fraction of one-tick travel (`hypot(vx,vy)`).
     * Opaque tip at the bullet; transparent tail opposite velocity (toward turret).
     * Trail is also clamped to distance traveled from the muzzle so it never starts behind the tank.
     */
    BULLET_TRAIL_TICK_FRACTION: 1.6,
    BULLET_TRAIL_MIN_PX: 10,
    /** Allow ~2.5 ticks of path at max speed so long flights stay visible. */
    BULLET_TRAIL_MAX_PX: 250,
    /**
     * For the first N travel ticks after leaving the muzzle, scale trail length down
     * so the streak does not read as starting behind the turret.
     */
    BULLET_TRAIL_EARLY_TRAVEL_TICKS: 2,
    BULLET_TRAIL_EARLY_SCALE: 0.35,
    BULLET_MAX_AGE_TICKS: 60,
    /** Minimum ticks between shots (20 Hz → 10 ticks ≈ 0.5s). */
    FIRE_COOLDOWN_TICKS: 10,

    WALL_MAX_HP: 50,

    TANK_ROTATION_SPEED: 0.12,

    COUNTDOWN_SECONDS: 3,
    /** Room holds the countdown until every human has connected, but no longer than this. */
    START_GATE_MAX_WAIT_MS: 4000,

    DEFAULT_MAP_ID: 'arena-classic',

    GAMEPLAY_SETTINGS: {
        BULLET_DAMAGE: { min: 1, max: 20, step: 1, default: 10 },
        TANK_SPEED: { min: 1, max: 10, step: 1, default: 5 },
        // min must be aligned with step so the range input can reach max (2+5n stops at 47).
        BULLET_SPEED: { min: 5, max: 50, step: 5, default: 15 }
    },

    /** Force-finish when all living humans miss room WebSocket presence (pings). */
    IDLE_PRESENCE_TIMEOUT_MS: 30_000,
    /** Force-finish when no human steer/thrust/fire while playing. Allows hiding behind cover. */
    IDLE_ACTION_TIMEOUT_MS: 60_000,

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,

    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    /** Poll while in the waiting room so creators transition when another player auto-starts the game. */
    WAITING_ROOM_POLL_INTERVAL_MS: 2000
} as const;

export type GameplaySettingRange = {
    min: number;
    max: number;
    step: number;
    default: number;
};

/** Snap a saved/slider value onto a setting's min/step/max grid. */
export function snapGameplaySetting(value: number, range: GameplaySettingRange): number {
    const { min, max, step } = range;
    if (!(step > 0)) return Math.min(max, Math.max(min, value));
    const snapped = Math.round((value - min) / step) * step + min;
    return Math.min(max, Math.max(min, snapped));
}

export type GamePhase = 'countdown' | 'playing' | 'finished';
