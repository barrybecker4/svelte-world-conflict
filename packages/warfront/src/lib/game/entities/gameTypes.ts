import type { GamePhase } from '#lib/game/constants/gameConstants.js';
import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';
import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
import type { ArenaId, BridgeSpan } from '#lib/game/maps/arenaDefs.js';

export type AiDifficulty = 'weak' | 'easy' | 'medium' | 'hard';

/** How long client-side scorch decals linger before fading out. */
export type ScorchedEarthFade = '1m' | '5m' | 'never';

/** Free-for-all (unique team per player) or fixed lobby teams. */
export type MatchMode = 'ffa' | 'teams';

export interface Player {
    slotIndex: number;
    /** Shared id = allies. FFA uses teamId === slotIndex. */
    teamId: number;
    name: string;
    color: string;
    isAI: boolean;
    userId?: string | null;
    difficulty?: AiDifficulty;
    eliminated: boolean;
    /** FFA only. Fixed when the HQ falls; 1 is the winner. */
    finishPlace?: number;
    /** Index into arena.spawns; used at match start then unused. */
    spawnIndex?: number;
    /** Stats for the results screen. */
    unitsBuilt: number;
    unitsLost: number;
    unitsKilled: number;
    structuresBuilt: number;
    structuresLost: number;
    structuresKilled: number;
}

export interface PlayerSlot {
    slotIndex: number;
    type: 'Set' | 'AI' | 'Open' | 'Disabled';
    name?: string;
    difficulty?: AiDifficulty;
    /** Lobby team assignment; ignored when matchMode is ffa. */
    teamId?: number;
    /** Index into arena.spawns; omitted/invalid until ensureSpawnAssignments. */
    spawnIndex?: number;
}

export interface GameSettings {
    arenaId?: ArenaId;
    fogOfWar?: boolean;
    gameSpeed?: number;
    unitCap?: number;
    scorchedEarthFade?: ScorchedEarthFade;
    matchMode?: MatchMode;
}

export interface GameplaySettings {
    arenaId: ArenaId;
    fogOfWar: boolean;
    gameSpeed: number;
    unitCap: number;
    scorchedEarthFade: ScorchedEarthFade;
    matchMode: MatchMode;
}

export interface PendingGameConfiguration {
    hostSlotIndex?: number;
    playerSlots: PlayerSlot[];
    settings: GameSettings;
}

/** A mass deposit that an extractor can be built on. */
export interface Mine {
    id: string;
    x: number;
    y: number;
    /** Structure id of the extractor built on this mine, if any. */
    extractorId: string | null;
}

export interface ArenaState {
    arenaId: ArenaId;
    /** World size in pixels (cells * CELL_SIZE). */
    width: number;
    height: number;
    /** Grid dimensions in cells. */
    cols: number;
    rows: number;
    /**
     * Walkability bit-pack (base64): bit 1 = walkable, 0 = blocked; row-major.
     * Prefer {@link walkableGrid} for reads/writes during simulation.
     */
    walkable: string;
    /**
     * Runtime decoded grid (0|1 per cell). Omitted from JSON / wire payloads.
     * Populated by {@link normalizeArenaWalkable}.
     */
    walkableGrid?: Uint8Array;
    /**
     * Water bit-pack (base64): bit 1 = water, 0 = dry; row-major.
     * Absent or empty means no water (legacy arenas). Prefer {@link waterGrid} at runtime.
     */
    water?: string;
    /**
     * Runtime decoded water grid (0|1 per cell). Omitted from JSON / wire payloads.
     * Populated by {@link normalizeArenaWater}.
     */
    waterGrid?: Uint8Array;
    /**
     * Fixed bridge decks for rendering (land gaps already encoded in {@link water}).
     * Optional — absent on arenas without rivers.
     */
    bridgeSpans?: BridgeSpan[];
    mines: Mine[];
    /** Spawn position (HQ location) per slot index actually in use. */
    spawns: Array<{ x: number; y: number }>;
}

export type OrderKind = 'move' | 'attackMove' | 'build' | 'assist' | 'attack';

export interface UnitOrder {
    kind: OrderKind;
    x: number;
    y: number;
    /** Target structure (build/assist/repair) or unit (assist/repair/attack) id. */
    targetId?: string;
}

export interface UnitState {
    id: string;
    owner: number;
    type: UnitTypeId;
    x: number;
    y: number;
    /** Radians; facing direction for rendering and turret alignment. */
    heading: number;
    hp: number;
    /** Current path waypoints in world coords (from A*), consumed front to back. */
    path: Array<{ x: number; y: number }> | null;
    /** Queued orders; orders[0] is active. */
    orders: UnitOrder[];
    /** Current combat target entity id (unit or structure). */
    targetId: string | null;
    fireCooldown: number;
    /** Ticks until this unit rescans for targets (staggered for CPU). */
    scanCooldown: number;
    /**
     * When true, idle skips auto-acquire/fire (set by Stop).
     * Cleared by attack and attack-move orders.
     */
    holdFire?: boolean;
    /** Consecutive ticks with negligible movement while pathing (stuck recovery). */
    moveStuckTicks?: number;
}

export interface FactoryProduction {
    unitType: UnitTypeId;
    /** 0..1 build progress. */
    progress: number;
}

export interface StructureState {
    id: string;
    owner: number;
    type: StructureTypeId;
    x: number;
    y: number;
    hp: number;
    /** 0..1; 0 = queued blueprint (not yet begun), (0,1) = under construction, 1 = complete. */
    buildProgress: number;
    /** Factory: queued unit types (orders[0] is not included; current is `production`). */
    buildQueue: UnitTypeId[];
    production: FactoryProduction | null;
    /** Factory: keep producing these types (round-robin) whenever idle. */
    autoBuild: UnitTypeId[];
    rallyX: number | null;
    rallyY: number | null;
    /** Extractor: id of the mine it sits on. */
    mineId: string | null;
    /** Tower/artillery combat state. */
    targetId: string | null;
    fireCooldown: number;
    scanCooldown: number;
    /** Stationary artillery: when true, skip auto-acquire and fire. */
    holdFire: boolean;
    /** Radians; turret aim direction for combat structures (art faces +x). */
    heading: number;
    /** Walkability cell indices this structure blocked (restored on destruction). */
    blockedCells: number[];
    /** Shield Generator: remaining absorb pool (0 when not a generator). */
    shieldPool: number;
    /** Ticks since this generator last absorbed damage (regen after quiet delay). */
    shieldQuietTicks: number;
}

export interface EconomyState {
    mass: number;
    energy: number;
    massStorage: number;
    energyStorage: number;
    /** Last tick's rates (per second), for the HUD. */
    massIncome: number;
    energyIncome: number;
    massDrain: number;
    energyDrain: number;
    /** 0..1 build speed multiplier applied last tick when stalled. */
    stallFactor: number;
}

export interface ResearchState {
    /** Completed project ids. */
    unlocked: ResearchProjectId[];
    /** Progress per project id (0..1), for in-flight projects. */
    progress: Partial<Record<ResearchProjectId, number>>;
    /** Projects currently receiving collective Research Plant capacity. */
    active: ResearchProjectId[];
}

/** Simulated arcing shell (artillery, rockets). Damage lands at (targetX, targetY). */
export type ProjectileStyle = 'shell' | 'fireball';

export interface ProjectileState {
    id: string;
    owner: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    ticksTotal: number;
    ticksElapsed: number;
    damage: number;
    /** Area of effect radius in world units. */
    aoe: number;
    /** Cosmetic shell look; defaults to shell when omitted (older state). */
    style?: ProjectileStyle;
}

/** Short-lived cosmetic event, consumed by the renderer. */
export type TracerStyle = 'kinetic' | 'laser' | 'lightning';

export interface TracerEvent {
    id: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    ticksRemaining: number;
    /** Cosmetic beam look (always set by combat). */
    style: TracerStyle;
}

export interface ExplosionEvent {
    id: string;
    x: number;
    y: number;
    /** Visual size category. */
    size: 'small' | 'medium' | 'large';
    ticksRemaining: number;
}

export interface WarfrontState {
    gameId: string;
    phase: GamePhase;
    gameplaySettings: GameplaySettings;
    countdownTicksRemaining: number;
    arena: ArenaState;
    players: Player[];
    /** Keyed by slot index. */
    economies: Record<number, EconomyState>;
    research: Record<number, ResearchState>;
    units: Record<string, UnitState>;
    structures: Record<string, StructureState>;
    projectiles: ProjectileState[];
    tracers: TracerEvent[];
    explosions: ExplosionEvent[];
    /** Surviving commander used as a representative winner (compat / single-player). */
    winnerId?: number;
    /** Winning team id when the match ends. */
    winnerTeamId?: number;
    /** Set when the room force-finishes for AFK / abandoned humans. */
    endReason?: 'idle_timeout';
    tick: number;
    nextEntityId: number;
    rngSeed: string;
    rngState: unknown;
    actionSeq: number;
}

export interface PendingGameData {
    status: 'PENDING';
    gameId: string;
    roomCode?: string;
    players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
    pendingConfiguration?: PendingGameConfiguration;
    createdAt?: number;
    rematchArrivedSlots?: number[];
}
