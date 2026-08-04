import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { SnakeRoomEnv } from '$lib/server/room/roomEnv';
import type { GameRecord } from '$lib/server/storage/types';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { reduceSnake } from '$lib/game/actions/reduce';
import type { SnakeAction } from '$lib/game/actions/types';
import { isSnakeQuiescent } from '$lib/game/simulation/quiescence';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { hashSnakeState } from '$lib/game/state/hashSnakeState';

function cloneSnakeState(state: SnakeState): SnakeState {
    return JSON.parse(JSON.stringify(state)) as SnakeState;
}

export const SnakeRoom = defineTickRoomDurableObject<
    SnakeRoomEnv,
    GameRecord,
    SnakeState,
    SnakeAction
>({
    roomName: 'SnakeRoom',
    tickMs: SNAKE_CONSTANTS.TICK_MS,
    tickDrive: 'client',
    cloneState: cloneSnakeState,
    getSimTick: state => state.tick,
    hashState: hashSnakeState,
    checksumIntervalTicks: 40,
    reduce: reduceSnake,
    isQuiescent: isSnakeQuiescent,
    createTickAction: () => ({ type: 'tickFrame' }),
    parseClientAction,
    resignOnDisconnect: true,
    idleTimeout: {
        presenceMs: SNAKE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
        actionMs: SNAKE_CONSTANTS.IDLE_ACTION_TIMEOUT_MS,
        getPlayerSlots: state => state.players.map(p => p.slotIndex),
        isPresenceHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            if (!player || player.isAI) return false;
            return !!state.snakes[slotIndex]?.alive;
        },
        isActionableHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            if (!player || player.isAI) return false;
            return state.phase === 'playing' && !!state.snakes[slotIndex]?.alive;
        },
        isActionIdlePhase: state => state.phase === 'playing',
        createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
    },
    validateResign(record, slotIndex) {
        if (!record.gameState) {
            return { ok: false, status: 400, error: 'Game not active' };
        }
        const phase = record.gameState.phase;
        if (phase !== 'playing' && phase !== 'countdown') {
            return { ok: false, status: 400, error: 'Game not active' };
        }
        const snake = record.gameState.snakes[slotIndex];
        if (!snake) {
            return { ok: false, status: 400, error: 'Player not found' };
        }
        if (!snake.alive) {
            return { ok: false, status: 400, error: 'Snake already dead' };
        }
        return { ok: true, action: { type: 'resign', slotIndex } };
    },
    getKvNamespace: env => env.SNAKE_KV,
    kvKeyPrefix: 'sn_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
    onGameCompleted: async ({ record, env }) => {
        await GameStatsService.createFromKv(env.SNAKE_KV).recordGameCompleted(record);
    }
});

function parseClientAction(raw: unknown): SnakeAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    const type = action.type;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;

    if (type === 'turn' && slotIndex !== null) {
        const direction = action.direction;
        if (direction === -1 || direction === 1) {
            // Server stamps atTick; ignore any client-provided value.
            return { type: 'turn', slotIndex, direction };
        }
    }

    return null;
}
