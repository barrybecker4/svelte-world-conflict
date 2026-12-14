import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { SnakeRoomEnv } from '#lib/server/room/roomEnv.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { reduceSnake } from '#lib/game/actions/reduce.js';
import type { SnakeAction } from '#lib/game/actions/types.js';
import { isSnakeQuiescent } from '#lib/game/simulation/quiescence.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { hashSnakeState } from '#lib/game/state/hashSnakeState.js';
import { parseClientAction } from './parseClientAction';
import { validateResign } from './validateResign';

function cloneSnakeState(state: SnakeState): SnakeState {
    return JSON.parse(JSON.stringify(state)) as SnakeState;
}

export const SnakeRoom = defineTickRoomDurableObject<SnakeRoomEnv, GameRecord, SnakeState, SnakeAction>({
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
    // Brief WS closes (reload, cellular blip, app switch) must not kill the snake.
    // Resign only after grace if the seat never resubscribes; explicit quit still resigns.
    resignOnDisconnect: true,
    disconnectResignGraceMs: SNAKE_CONSTANTS.DISCONNECT_RESIGN_GRACE_MS,
    idleTimeout: {
        // Presence only: straight-line play sends no turn actions, so action idle
        // false-positives as AFK. Absent seats resign individually (not whole match).
        presenceMs: SNAKE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
        presenceWarnMs: SNAKE_CONSTANTS.IDLE_PRESENCE_WARN_MS,
        absentHumanPolicy: 'resignAbsent',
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
