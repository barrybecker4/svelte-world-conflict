import type { GamePhase, ScoreToOption, FrictionOption } from '#lib/game/constants/gameConstants.js';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export const DEFAULT_AI_DIFFICULTY: AiDifficulty = 'medium';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    userId?: string | null;
    difficulty?: AiDifficulty;
}

export interface PlayerSlot {
    slotIndex: number;
    type: 'Set' | 'AI' | 'Open' | 'Disabled';
    name?: string;
    difficulty?: AiDifficulty;
    /** Rematch: prior seat holder still deciding whether to rejoin. */
    reservedFor?: string;
}

export interface GameSettings {
    /** Seat count / table shape (2–6). */
    tableSize: number;
    scoreTo: ScoreToOption;
    /** Puck coast drag preset. */
    puckFriction: FrictionOption;
}

export interface GameplaySettings {
    scoreTo: ScoreToOption;
    /** Absent on older persisted matches — treated as Normal. */
    puckFriction?: FrictionOption;
}

export interface PendingGameConfiguration {
    hostSlotIndex?: number;
    playerSlots: PlayerSlot[];
    settings: GameSettings;
}

export interface Vec2 {
    x: number;
    y: number;
}

export interface WallSegment {
    /** Segment endpoints (world). */
    ax: number;
    ay: number;
    bx: number;
    by: number;
}

export interface GoalDef {
    slotIndex: number;
    /** Goal mouth endpoints along the table edge. */
    ax: number;
    ay: number;
    bx: number;
    by: number;
    /** Midpoint of the goal (Voronoi site + home mallet). */
    midX: number;
    midY: number;
    /** Outward normal from table center through goal mid (unit). */
    outwardX: number;
    outwardY: number;
    sealed: boolean;
}

export interface TableGeometry {
    vertices: Vec2[];
    walls: WallSegment[];
    goals: GoalDef[];
    centerX: number;
    centerY: number;
    /** Bounding box for canvas fit. */
    width: number;
    height: number;
}

export interface MalletState {
    slotIndex: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    /** False when resigned / eliminated. */
    active: boolean;
    /** Smoothed AI pursuit point (authoritative; omitted for humans). */
    aimX?: number;
    aimY?: number;
}

export interface PuckState {
    x: number;
    y: number;
    vx: number;
    vy: number;
}

export interface WebHockeyState {
    gameId: string;
    phase: GamePhase;
    gameplaySettings: GameplaySettings;
    tableSize: number;
    countdownTicksRemaining: number;
    faceoffTicksRemaining: number;
    table: TableGeometry;
    players: Player[];
    mallets: Record<number, MalletState>;
    puck: PuckState;
    scores: Record<number, number>;
    /** Slot that last touched the puck, or null after face-off. */
    lastTouchSlot: number | null;
    /** One-tick SFX cues for clients (replaced each simulateTick). */
    sfxEvents: SfxEvent[];
    /** Consecutive playing ticks the puck has been nearly stopped (dead-puck rule). */
    puckStillTicks?: number;
    eliminated: number[];
    winnerId?: number;
    endReason?: 'idle_timeout' | 'no_humans';
    tick: number;
    rngSeed: string;
    rngState: unknown;
    actionSeq: number;
}

/** Transient audio cues attached to authoritative state for one tick. */
export type SfxEvent =
    | { kind: 'wall'; intensity: number }
    | { kind: 'mallet'; intensity: number }
    /** `slotIndex` is the goal that was scored into. */
    | { kind: 'goal'; slotIndex: number };

export interface PendingGameData {
    status: 'PENDING';
    gameId: string;
    players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
    pendingConfiguration?: PendingGameConfiguration;
    createdAt?: number;
    rematchArrivedSlots?: number[];
    roomCode?: string;
}
