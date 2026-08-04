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
import { parseClientAction } from './parseClientAction';
import { validateResign } from './validateResign';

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
    validateResign,
    getKvNamespace: env => env.SNAKE_KV,
    kvKeyPrefix: 'sn_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
    onGameCompleted: async ({ record, env }) => {
        await GameStatsService.createFromKv(env.SNAKE_KV).recordGameCompleted(record);
    }
});
