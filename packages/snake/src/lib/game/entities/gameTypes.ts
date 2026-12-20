import type { BoardPreset, FoodKind, GamePhase, HeadOnMode } from '#lib/game/constants/gameConstants.js';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    difficulty?: AiDifficulty;
    /** Platform account id when the seat is a signed-in human. */
    userId?: string | null;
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
    boardPreset: BoardPreset;
    boardWidth?: number;
    boardHeight?: number;
    /** Body-widths per second (1 = one thickness per second). */
    speed: number;
    snakeThickness: number;
    growthPerFood: number;
    turnAngleDegrees: number;
    foodCount: number;
    foodKind: FoodKind;
    wrapBoard: boolean;
    headOnMode: HeadOnMode;
    totalRounds: number;
}

export interface ResolvedGameplaySettings {
    boardPreset: BoardPreset;
    arenaWidth: number;
    arenaHeight: number;
    speedUnitsPerSec: number;
    snakeThickness: number;
    growthPerFood: number;
    turnAngleDegrees: number;
    foodCount: number;
    foodKind: FoodKind;
    wrapBoard: boolean;
    headOnMode: HeadOnMode;
    totalRounds: number;
}

export interface PendingGameConfiguration {
    hostSlotIndex?: number;
    playerSlots: PlayerSlot[];
    settings: GameSettings;
}

export interface Point {
    x: number;
    y: number;
}

export interface SnakeEntity {
    slotIndex: number;
    /** Head-first polyline in world units. */
    path: Point[];
    /** Heading in radians. */
    heading: number;
    /** Target body length in world units. */
    length: number;
    alive: boolean;
    /** Visual fade after death; 0 when fully gone. */
    fadeTicksRemaining: number;
    /** AI-only: ticks remaining before a non-emergency turn is allowed. */
    aiTurnCooldown?: number;
    /** AI-only: sticky pivot direction while escaping danger. */
    aiCommitDir?: -1 | 1;
    /** AI-only: consecutive same-direction turns in the current chain (voluntary or emergency). */
    aiCommitSteps?: number;
    /** AI-only: direction of the most recent turn (for same-dir chain limits). */
    aiRecentTurnDir?: -1 | 1;
    /**
     * AI-only: straight ticks since the last turn. Same-dir chain memory is kept until
     * the snake has traveled far enough that another same-dir turn won't hit the neck.
     */
    aiStraightSinceTurn?: number;
    /**
     * AI-only: signed net turn angle (degrees) recently applied. Decays while straight.
     * Caps spirals that clear the short chain window but still curl into the neck.
     */
    aiCurlDegrees?: number;
}

export interface FoodItem {
    id: number;
    x: number;
    y: number;
    kind: FoodKind;
}

/** How a snake died this round (authoritative; used for SFX/VFX). */
export type DeathCause = 'wall' | 'self' | 'snake';

export interface DeathInfo {
    cause: DeathCause;
    x: number;
    y: number;
}

export interface SnakeState {
    gameId: string;
    phase: GamePhase;
    gameplaySettings: ResolvedGameplaySettings;
    countdownTicksRemaining: number;
    interstitialTicksRemaining: number;
    arenaWidth: number;
    arenaHeight: number;
    players: Player[];
    snakes: Record<number, SnakeEntity>;
    foods: FoodItem[];
    nextFoodId: number;
    /** Slot indexes eliminated this round (in order). */
    eliminated: number[];
    /** Per-slot death cause and impact point for this round. */
    deathInfo: Record<number, DeathInfo>;
    roundNumber: number;
    totalRounds: number;
    roundWins: Record<number, number>;
    peakLength: Record<number, number>;
    /** Winner of the round just finished; undefined = draw. */
    roundWinnerId?: number;
    /** Match winners (shared victory allowed). */
    matchWinnerIds?: number[];
    /** Set when the room force-finishes for AFK / abandoned humans. */
    endReason?: 'idle_timeout';
    /**
     * Sim tick of the last meaningful round progress (elimination or food growth).
     * Used for AI hunger escalation and no-progress stalemate resolution.
     */
    lastProgressTick: number;
    tick: number;
    rngSeed: string;
    rngState: unknown;
    actionSeq: number;
}

export interface PendingGameData {
    status: 'PENDING';
    gameId: string;
    players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
    pendingConfiguration?: PendingGameConfiguration;
    createdAt?: number;
    rematchArrivedSlots?: number[];
    roomCode?: string;
}
