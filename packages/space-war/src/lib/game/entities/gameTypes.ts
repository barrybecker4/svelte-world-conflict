import type { GamePhase } from '#lib/game/constants/gameConstants.js';
import type { RotateDirection, ShiftEnergyDirection } from '#lib/game/actions/types.js';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export const DEFAULT_AI_DIFFICULTY: AiDifficulty = 'medium';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    userId?: string | null;
    difficulty?: AiDifficulty;
    kills: number;
    deaths: number;
}

export interface PlayerSlot {
    slotIndex: number;
    type: 'Set' | 'AI' | 'Open' | 'Disabled';
    name?: string;
    difficulty?: AiDifficulty;
}

export interface GameSettings {
    planetCount?: number;
    worldWidth?: number;
    worldHeight?: number;
    gravityMultiplier?: number;
    phaserRange?: number;
    shipMaxSpeed?: number;
    shipThrustAccel?: number;
    respawnDelaySec?: number;
    matchMinutes?: number;
}

export interface GameplaySettings {
    planetCount: number;
    worldWidth: number;
    worldHeight: number;
    gravityMultiplier: number;
    phaserRange: number;
    shipMaxSpeed: number;
    shipThrustAccel: number;
    respawnDelaySec: number;
    matchMinutes: number;
}

export interface PendingGameConfiguration {
    hostSlotIndex?: number;
    playerSlots: PlayerSlot[];
    settings: GameSettings;
}

export interface ShipControl {
    rotate: RotateDirection;
    thrust: boolean;
    cloak: boolean;
    shiftEnergy: ShiftEnergyDirection;
}

export type HyperspacePhase = 'out' | 'in' | null;

export interface ShipState {
    slotIndex: number;
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    weaponEnergy: number;
    shieldEnergy: number;
    weaponCapacity: number;
    shieldCapacity: number;
    alive: boolean;
    invulnerableTicks: number;
    respawnTicksRemaining: number;
    isCloaked: boolean;
    hyperspacePhase: HyperspacePhase;
    hyperspaceTicksRemaining: number;
    hyperspaceOriginX: number | null;
    hyperspaceOriginY: number | null;
    hyperspaceOriginAngle: number | null;
    control: ShipControl;
    firePhaserPending: boolean;
    firePhotonPending: boolean;
    hyperspacePending: boolean;
    lastImpulseEnergyTick: number;
    lastCloakEnergyTick: number;
}

export interface PlanetState {
    id: string;
    x: number;
    y: number;
    radius: number;
    mass: number;
}

export interface PhotonState {
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    ownerId: number;
    age: number;
}

export interface ExplosionState {
    id: string;
    x: number;
    y: number;
    ticksRemaining: number;
}

export interface SpaceWarState {
    gameId: string;
    phase: GamePhase;
    gameplaySettings: GameplaySettings;
    countdownTicksRemaining: number;
    countdownStartAt?: number;
    matchTicksRemaining: number;
    matchStartAt?: number;
    worldWidth: number;
    worldHeight: number;
    players: Player[];
    ships: Record<number, ShipState>;
    planets: PlanetState[];
    photons: PhotonState[];
    explosions: ExplosionState[];
    winnerId?: number;
    /** Set when the room force-finishes for AFK / abandoned humans. */
    endReason?: 'idle_timeout';
    tick: number;
    nextPhotonId: number;
    nextExplosionId: number;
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
