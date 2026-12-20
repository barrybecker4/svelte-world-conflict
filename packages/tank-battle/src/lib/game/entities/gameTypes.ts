import type { GamePhase } from '#lib/game/constants/gameConstants.js';
import type { SteerDirection, ThrustDirection } from '#lib/game/actions/types.js';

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
}

export interface GameSettings {
    mapId: string;
    bulletDamage?: number;
    tankSpeed?: number;
    bulletSpeed?: number;
}

export interface GameplaySettings {
    bulletDamage: number;
    tankSpeed: number;
    bulletSpeed: number;
}

export interface PendingGameConfiguration {
    hostSlotIndex?: number;
    playerSlots: PlayerSlot[];
    settings: GameSettings;
}

export interface TankControl {
    steer: SteerDirection;
    thrust: ThrustDirection;
}

export interface TankState {
    slotIndex: number;
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    health: number;
    maxHealth: number;
    alive: boolean;
    control: TankControl;
    /** Edge-triggered fire request; consumed on the next simulateTick. */
    firePending: boolean;
    /** Ticks until this tank may fire again (decremented each simulateTick). */
    fireCooldownRemaining: number;
    /**
     * Last non-neutral steer/thrust received since the previous tick. Lets a tap that is pressed
     * and released between two ticks still move the tank for one tick. Consumed by simulateTick.
     */
    controlLatch?: Partial<TankControl>;
}

export interface BulletState {
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    ownerId: number;
    age: number;
}

export interface WallSegment {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    health: number;
    maxHealth: number;
    destroyed: boolean;
}

export interface TankBattleState {
    gameId: string;
    phase: GamePhase;
    gameplaySettings: GameplaySettings;
    /** Ticks remaining in countdown phase (decremented each simulateTick while countdown). */
    countdownTicksRemaining: number;
    mapId: string;
    arenaWidth: number;
    arenaHeight: number;
    players: Player[];
    tanks: Record<number, TankState>;
    walls: WallSegment[];
    bullets: BulletState[];
    eliminated: number[];
    winnerId?: number;
    /** Set when the room force-finishes for AFK / abandoned humans. */
    endReason?: 'idle_timeout';
    tick: number;
    nextBulletId: number;
    rngSeed: string;
    rngState: unknown;
    /** Monotonic action seq reflected by this state (incremented per applied action). */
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
