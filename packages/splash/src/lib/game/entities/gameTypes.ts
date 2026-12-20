import type { GamePhase, PaintMode, RenderMethod } from '#lib/game/constants/gameConstants.js';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    userId?: string | null;
    difficulty?: AiDifficulty;
    /** Opponent fluid drained through this player's hole. */
    stealVolume: number;
    /** Own-color fluid drained through this player's hole (tiebreak). */
    ownDrained: number;
}

export interface PlayerSlot {
    slotIndex: number;
    type: 'Set' | 'AI' | 'Open' | 'Disabled';
    name?: string;
    difficulty?: AiDifficulty;
}

export interface GameSettings {
    matchMinutes?: number;
    renderMethod?: RenderMethod;
    powerRegenPerSec?: number;
    /** Stream intensity (scales jet, gravity, and emit/drain rates). */
    spawnSpeed?: number;
    /** Fluid viscosity (higher = more like maple syrup / toothpaste). */
    viscosity?: number;
    /** Cap on live MLS-MPM particles. */
    maxParticles?: number;
    /** MPM grid resolution (n×n cells). */
    gridN?: number;
}

export interface GameplaySettings {
    matchMinutes: number;
    renderMethod: RenderMethod;
    powerRegenPerSec: number;
    spawnSpeed: number;
    viscosity: number;
    maxParticles: number;
    gridN: number;
}

export interface PendingGameConfiguration {
    hostSlotIndex?: number;
    playerSlots: PlayerSlot[];
    settings: GameSettings;
}

/** Lobby / waiting-room payload before the match becomes ACTIVE. */
export interface PendingGameData {
    gameId: string;
    roomCode?: string;
    status: 'PENDING';
    players: Player[];
    pendingConfiguration?: PendingGameConfiguration;
    createdAt: number;
    rematchArrivedSlots?: number[];
}

/** Transient build/destroy cursor shown to other human players. */
export interface PaintIndicator {
    cell: number;
    mode: PaintMode;
    active: boolean;
}

export interface SeatRuntime {
    slotIndex: number;
    power: number;
    paintMode: PaintMode;
    paintIndicator: PaintIndicator;
    /** False when resigned / idle-dropped. Missing treated as true for older records. */
    active: boolean;
}

/** Wire-facing fluid render state (packed). Full MPM lives off-state on the host. */
export interface FluidRenderState {
    soupB64: string;
    /** Nibble-packed occupancy: 0 empty, 1..P = builder compact player index. */
    occupancyB64: string;
    particleCount: number;
}

/** Transient Match cues attached to authoritative state for one tick. */
export type SfxEvent =
    | { kind: 'splash'; intensity: number }
    | { kind: 'flow'; intensity: number }
    | { kind: 'build'; intensity: number }
    | { kind: 'destroy'; intensity: number };

export interface SplashState {
    gameId: string;
    actionSeq: number;
    phase: GamePhase;
    tick: number;
    players: Player[];
    seats: SeatRuntime[];
    settings: GameplaySettings;
    matchStartedAt: number | null;
    matchEndsAt: number | null;
    countdownEndsAt: number | null;
    winnerSlotIndices: number[];
    fluid: FluidRenderState;
    /** One-tick Match cues for clients (replaced each host tick). */
    sfxEvents: SfxEvent[];
    rngSeed: number;
    rngState: number;
}
