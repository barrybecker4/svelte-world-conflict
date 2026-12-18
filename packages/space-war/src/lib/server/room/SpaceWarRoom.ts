import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { SpaceWarRoomEnv } from '#lib/server/room/roomEnv.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { migrateSpaceWarState } from '#lib/game/simulation/shipPhysics.js';
import { reduceSpaceWar } from '#lib/game/actions/reduce.js';
import type { SpaceWarAction } from '#lib/game/actions/types.js';
import { isSpaceWarQuiescent } from '#lib/game/simulation/quiescence.js';
import { spaceWarDurableCheckpointKey } from '#lib/game/state/durableCheckpoint.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';

export const SpaceWarRoom = defineTickRoomDurableObject<
    SpaceWarRoomEnv,
    GameRecord,
    SpaceWarState,
    SpaceWarAction
>({
    roomName: 'SpaceWarRoom',
    tickMs: SPACE_WAR_CONSTANTS.TICK_MS,
    fixedRateTicks: true,
    reduce: reduceSpaceWar,
    isQuiescent: isSpaceWarQuiescent,
    // Kills / deaths persist at once so a DO restart cannot roll them back (#500).
    durableCheckpointKey: spaceWarDurableCheckpointKey,
    createTickAction: () => ({ type: 'tickFrame', nowMs: Date.now() }),
    parseClientAction,
    idleTimeout: {
        // Presence only: coasting / orbiting sends no control edges, so action idle
        // false-positives as AFK. finishMatch (default) — resign still ends the whole
        // timed deathmatch, so per-seat resignAbsent is not used here.
        presenceMs: SPACE_WAR_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
        presenceWarnMs: SPACE_WAR_CONSTANTS.IDLE_PRESENCE_WARN_MS,
        getPlayerSlots: state => state.players.map(p => p.slotIndex),
        isPresenceHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            return !!player && !player.isAI;
        },
        isActionableHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            if (!player || player.isAI || state.phase !== 'playing') return false;
            const ship = state.ships[slotIndex];
            return !!ship?.alive && ship.respawnTicksRemaining <= 0;
        },
        isActionIdlePhase: state => state.phase === 'playing',
        createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
    },
    validateResign(record, slotIndex) {
        if (!record.gameState || record.gameState.phase !== 'playing') {
            return { ok: false, status: 400, error: 'Game not active' };
        }
        const ship = record.gameState.ships[slotIndex];
        if (!ship) {
            return { ok: false, status: 400, error: 'Player not found' };
        }
        if (!ship.alive) {
            return { ok: false, status: 400, error: 'Ship already destroyed' };
        }
        return { ok: true, action: { type: 'resign', slotIndex } };
    },
    getKvNamespace: env => env.SPACE_WAR_KV,
    kvKeyPrefix: 'sw_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
    migrateRecord: migrateGameRecord,
    onGameCompleted: async ({ record, env }) => {
        await GameStatsService.createFromKv(env.SPACE_WAR_KV).recordGameCompleted(record);
    }
});

function migrateGameRecord(record: GameRecord): void {
    const gs = record.gameState;
    if (!gs) return;

    if (gs.countdownTicksRemaining === undefined) {
        gs.countdownTicksRemaining =
            gs.phase === 'playing' || gs.phase === 'finished'
                ? 0
                : SPACE_WAR_CONSTANTS.COUNTDOWN_SECONDS * SPACE_WAR_CONSTANTS.TICK_RATE_HZ;
    }

    if (!gs.rngSeed) {
        const rng = new RandomNumberGenerator(`sw-${record.gameId}`);
        const saved = rng.getState();
        gs.rngSeed = saved.seed;
        gs.rngState = saved.state;
    }

    if (gs.actionSeq === undefined) {
        gs.actionSeq = gs.tick ?? 0;
    }

    migrateSpaceWarState(gs);
}

function parseClientAction(raw: unknown): SpaceWarAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    const type = action.type;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;
    if (slotIndex === null) return null;

    if (type === 'rotate') {
        const direction = action.direction;
        if (direction === 'left' || direction === 'straight' || direction === 'right') {
            return { type: 'rotate', slotIndex, direction };
        }
    }
    if (type === 'thrust' && typeof action.active === 'boolean') {
        return { type: 'thrust', slotIndex, active: action.active };
    }
    if (type === 'cloak' && typeof action.active === 'boolean') {
        return { type: 'cloak', slotIndex, active: action.active };
    }
    if (type === 'shiftEnergy') {
        const direction = action.direction;
        if (direction === 'none' || direction === 'toWeapon' || direction === 'toShield') {
            return { type: 'shiftEnergy', slotIndex, direction };
        }
    }
    if (type === 'firePhaser') return { type: 'firePhaser', slotIndex };
    if (type === 'firePhoton') return { type: 'firePhoton', slotIndex };
    if (type === 'hyperspace') return { type: 'hyperspace', slotIndex };

    return null;
}
