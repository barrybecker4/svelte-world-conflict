import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { TankBattleRoomEnv } from '#lib/server/room/roomEnv.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { TankBattleState, TankState } from '#lib/game/entities/gameTypes.js';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { reduceTankBattle } from '#lib/game/actions/reduce.js';
import type { SteerDirection, TankBattleAction, ThrustDirection } from '#lib/game/actions/types.js';
import { isTankBattleQuiescent } from '#lib/game/simulation/quiescence.js';
import { tankBattleDurableCheckpointKey } from '#lib/game/state/durableCheckpoint.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';

export const TankBattleRoom = defineTickRoomDurableObject<
    TankBattleRoomEnv,
    GameRecord,
    TankBattleState,
    TankBattleAction
>({
    roomName: 'TankBattleRoom',
    tickMs: TANK_BATTLE_CONSTANTS.TICK_MS,
    reduce: reduceTankBattle,
    isQuiescent: isTankBattleQuiescent,
    // Destroyed walls / eliminations persist at once so a DO restart cannot roll them back (#275).
    durableCheckpointKey: tankBattleDurableCheckpointKey,
    // Lobby players load the arena after the start notice; do not run the countdown until they
    // are connected, or they miss it (#273).
    startGate: {
        getRequiredSlots: state => state.players.filter(p => !p.isAI).map(p => p.slotIndex),
        isAtStart: state =>
            state.phase === 'countdown' &&
            state.countdownTicksRemaining ===
                TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ,
        maxWaitMs: TANK_BATTLE_CONSTANTS.START_GATE_MAX_WAIT_MS
    },
    createTickAction: () => ({ type: 'tickFrame' }),
    // Snapshot ticks so a missed steer/thrust/fire/tick cannot leave one browser on
    // stale poses until a manual requestSnapshot (ADR 0013 tickSync).
    tickSync: 'snapshot',
    // Host-only inputs: peers adopt tank poses from the next tick snapshot so
    // dropped client actions cannot open seq-gap freezes during active play.
    relayClientActions: false,
    parseClientAction,
    idleTimeout: {
        presenceMs: TANK_BATTLE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
        actionMs: TANK_BATTLE_CONSTANTS.IDLE_ACTION_TIMEOUT_MS,
        getPlayerSlots: state => state.players.map(p => p.slotIndex),
        isPresenceHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            return !!player && !player.isAI;
        },
        isActionableHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            if (!player || player.isAI || state.phase !== 'playing') return false;
            return !!state.tanks[slotIndex]?.alive;
        },
        isActionIdlePhase: state => state.phase === 'playing',
        createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
    },
    validateResign(record, slotIndex) {
        if (!record.gameState || record.gameState.phase !== 'playing') {
            return { ok: false, status: 400, error: 'Game not active' };
        }
        const tank = record.gameState.tanks[slotIndex];
        if (!tank) {
            return { ok: false, status: 400, error: 'Player not found' };
        }
        if (!tank.alive) {
            return { ok: false, status: 400, error: 'Tank already destroyed' };
        }
        return { ok: true, action: { type: 'resign', slotIndex } };
    },
    getKvNamespace: env => env.TANK_BATTLE_KV,
    kvKeyPrefix: 'tb_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
    migrateRecord: migrateGameRecord,
    onGameCompleted: async ({ record, env }) => {
        await GameStatsService.createFromKv(env.TANK_BATTLE_KV).recordGameCompleted(record);
    }
});

function migrateGameRecord(record: GameRecord): void {
    const gs = record.gameState;
    if (!gs) return;

    const legacy = gs as TankBattleState & {
        countdownEndsAt?: number;
        lastTickAt?: number;
        gameplaySettings?: unknown;
    };

    if (!legacy.gameplaySettings) {
        const defaults = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS;
        legacy.gameplaySettings = {
            bulletDamage: defaults.BULLET_DAMAGE.default,
            tankSpeed: defaults.TANK_SPEED.default,
            bulletSpeed: defaults.BULLET_SPEED.default
        };
    }

    if (legacy.countdownTicksRemaining === undefined) {
        legacy.countdownTicksRemaining =
            legacy.phase === 'playing' || legacy.phase === 'finished'
                ? 0
                : TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ;
    }

    if (!legacy.rngSeed) {
        const rng = new RandomNumberGenerator(`tb-${record.gameId}`);
        const saved = rng.getState();
        legacy.rngSeed = saved.seed;
        legacy.rngState = saved.state;
    }

    if (legacy.actionSeq === undefined) {
        legacy.actionSeq = legacy.tick ?? 0;
    }

    for (const tank of Object.values(legacy.tanks)) {
        migrateTankState(
            tank as TankState & {
                input?: {
                    rotateLeft?: boolean;
                    rotateRight?: boolean;
                    thrustForward?: boolean;
                    thrustReverse?: boolean;
                };
                hasActiveBullet?: boolean;
                firePressed?: boolean;
            }
        );
    }

    delete legacy.countdownEndsAt;
    delete legacy.lastTickAt;
}

function migrateTankState(
    tank: TankState & {
        input?: {
            rotateLeft?: boolean;
            rotateRight?: boolean;
            thrustForward?: boolean;
            thrustReverse?: boolean;
        };
        hasActiveBullet?: boolean;
        firePressed?: boolean;
    }
): void {
    if (!tank.control) {
        const input = tank.input;
        let steer: SteerDirection = 'straight';
        let thrust: ThrustDirection = 'parked';
        if (input?.rotateLeft && !input.rotateRight) steer = 'left';
        else if (input?.rotateRight && !input.rotateLeft) steer = 'right';
        if (input?.thrustForward && !input.thrustReverse) thrust = 'forwards';
        else if (input?.thrustReverse && !input.thrustForward) thrust = 'backwards';
        tank.control = { steer, thrust };
    }
    if (tank.firePending === undefined) {
        tank.firePending = !!tank.firePressed;
    }
    delete tank.input;
    delete tank.hasActiveBullet;
    delete tank.firePressed;
}

function parseClientAction(raw: unknown): TankBattleAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    const type = action.type;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;

    if (type === 'steer' && slotIndex !== null) {
        const direction = action.direction;
        if (direction === 'left' || direction === 'straight' || direction === 'right') {
            return { type: 'steer', slotIndex, direction };
        }
    }
    if (type === 'thrust' && slotIndex !== null) {
        const direction = action.direction;
        if (direction === 'forwards' || direction === 'parked' || direction === 'backwards') {
            return { type: 'thrust', slotIndex, direction };
        }
    }
    if (type === 'fire' && slotIndex !== null) {
        return { type: 'fire', slotIndex };
    }

    return null;
}
