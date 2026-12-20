export type GamePhase = 'countdown' | 'playing' | 'finished';
export type RenderMethod = 'particle' | 'splat-threshold';

export const RENDER_METHOD_OPTIONS = [
    { id: 'particle', label: 'Particles' },
    { id: 'splat-threshold', label: 'Splat with threshold' }
] as const;

export function isRenderMethod(value: unknown): value is RenderMethod {
    return value === 'particle' || value === 'splat-threshold';
}

export function renderMethodLabel(method: RenderMethod): string {
    return RENDER_METHOD_OPTIONS.find(option => option.id === method)?.label ?? 'Particles';
}

export const SPLASH_CONSTANTS = {
    MAX_PLAYERS: 4,
    MIN_PLAYERS: 2,

    TICK_MS: 100,

    GRID_N: 80,
    MAX_PARTICLES: 3500,
    /** Unpaintable left/right margin so streams can seep around dams. */
    GUTTER_CELLS: 2,
    /**
     * Unpaintable top margin: spigot band plus a 2-cell overflow channel.
     * MLS-MPM cannot reliably flow through a 2-cell-tall lid gap.
     */
    TOP_GUTTER_CELLS: 4,
    /** Visual / emit depth of the spigot inside the top gutter. */
    SPIGOT_DEPTH_CELLS: 2,
    HOLE_RADIUS_CELLS: 4,
    /** Spigot mouth half-width in cells (full width ≈ 5). */
    SPIGOT_HALF_WIDTH_CELLS: 2,
    /** MPM substeps per game tick (dt≈1.5e-4 → ~0.007s sim per 0.1s wall). */
    FIXED_SUBSTEPS: 48,

    /**
     * Gravity at default stream speed (unit-square / sim-second²).
     * Host sim scales this with spawnSpeed so the Stream speed slider is perceptible
     * (raw jet velocity alone is dwarfed by gravity).
     */
    GRAVITY: -60,

    EMIT_PER_COLOR_PER_SEC: 70,
    DRAIN_PER_COLOR_PER_SEC: 70,

    POWER_MAX: 100,
    POWER_RECHARGE_PER_SEC: 10,
    BUILD_COST_PER_CELL: 2,
    DESTROY_COST_PER_CELL: 2.5,

    COUNTDOWN_SECONDS: 3,

    CONFIG: {
        MATCH_MINUTES: { min: 1, max: 5, step: 1, default: 2 },
        RENDER_METHOD: { default: 'splat-threshold' as RenderMethod },
        POWER_REGEN_PER_SEC: { min: 2, max: 20, step: 1, default: 10 },
        /** Stream intensity: scales jet velocity, gravity, and emit/drain rates. */
        SPAWN_SPEED: { min: 0.25, max: 2, step: 0.25, default: 0.75 },
        /** MLS-MPM viscosity amount. Higher = stickier syrup (PIC + no-slip), not Cauchy bounce. */
        VISCOSITY: { min: 0, max: 0.8, step: 0.05, default: 0.35 },
        /** Cap on live MLS-MPM particles (higher = denser fluid, more CPU). */
        MAX_PARTICLES: { min: 1000, max: 8000, step: 500, default: 3500 },
        /** MPM grid resolution (n×n). Higher = finer walls and fluid, more CPU. */
        GRID_N: { min: 70, max: 120, step: 5, default: 80 }
    },

    /**
     * Soft warn (`playerAway`) after this many ms without room WS presence.
     * Resign that seat only after IDLE_PRESENCE_TIMEOUT_MS — not the whole match.
     */
    IDLE_PRESENCE_WARN_MS: 45_000,
    /** Resign an absent living human after this many ms without room WS presence (pings). */
    IDLE_PRESENCE_TIMEOUT_MS: 90_000,

    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000,
    ERROR_MESSAGE_TIMEOUT_MS: 3000,
    INPUT_SEND_INTERVAL_MS: 50,

    /** Per-slot identity colors (hex). Soup uses each active player's color in compact order. */
    PLAYER_COLORS: ['#51B8FF', '#FF6B6B', '#7CFF6B', '#FFD56B'] as const,

    /** Wall-impact speed below this is ignored for splash SFX (unit-square / sim-sec). */
    SPLASH_SFX_MIN_IMPACT: 3.5,
    /** Minimum hard wall hits in a tick before a glob splash one-shot fires. */
    SPLASH_SFX_MIN_HITS: 18,
    /** Single-particle impact that maps to full splash intensity. */
    SPLASH_SFX_FULL_IMPACT: 28,
    /** Sum of wall impacts that maps to full splash intensity (cluster energy). */
    SPLASH_SFX_FULL_ENERGY: 220,
    /** Mean particle speed that maps to full flow-bed volume. */
    FLOW_SFX_FULL_SPEED: 12
} as const;

/**
 * Map Stream speed slider → sim params that players can actually perceive.
 * Jet velocity alone is negligible vs gravity; scale fall + volume flow together.
 */
export function streamSpeedSimParams(spawnSpeed: number): {
    spawnSpeed: number;
    gravity: number;
    emitPerColorPerSec: number;
    drainPerColorPerSec: number;
} {
    const factor = spawnSpeed / SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED.default;
    return {
        spawnSpeed,
        gravity: SPLASH_CONSTANTS.GRAVITY * factor,
        emitPerColorPerSec: SPLASH_CONSTANTS.EMIT_PER_COLOR_PER_SEC * factor,
        drainPerColorPerSec: SPLASH_CONSTANTS.DRAIN_PER_COLOR_PER_SEC * factor
    };
}

export type PaintMode = 'build' | 'destroy';
