import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { WarfrontRoomEnv } from '#lib/server/room/roomEnv.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import { isWarfrontQuiescent } from '#lib/game/simulation/quiescence.js';
import { normalizeWarfrontState } from '#lib/game/maps/normalizeArena.js';
import { parseClientAction } from '#lib/server/room/parseClientAction.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';

export const WarfrontRoom = defineTickRoomDurableObject<WarfrontRoomEnv, GameRecord, WarfrontState, WarfrontAction>({
    roomName: 'WarfrontRoom',
    tickMs: WARFRONT_CONSTANTS.TICK_MS,
    reduce: reduceWarfront,
    isQuiescent: isWarfrontQuiescent,
    createTickAction: () => ({ type: 'tickFrame' }),
    parseClientAction,
    idleTimeout: {
        actionMs: WARFRONT_CONSTANTS.IDLE_ACTION_TIMEOUT_MS,
        getPlayerSlots: state => state.players.map(p => p.slotIndex),
        isPresenceHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            return !!player && !player.isAI && !player.eliminated;
        },
        isActionableHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            return !!player && !player.isAI && !player.eliminated && state.phase === 'playing';
        },
        isActionIdlePhase: state => state.phase === 'playing',
        hasActiveAI: state => state.players.some(p => p.isAI && !p.eliminated),
        createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
    },
    migrateRecord(record) {
        if (record.gameState) {
            normalizeWarfrontState(record.gameState);
        }
    },
    validateResign(record, slotIndex) {
        if (!record.gameState || record.gameState.phase !== 'playing') {
            return { ok: false, status: 400, error: 'Game not active' };
        }
        const player = record.gameState.players.find(p => p.slotIndex === slotIndex);
        if (!player) {
            return { ok: false, status: 400, error: 'Player not found' };
        }
        if (player.eliminated) {
            return { ok: false, status: 400, error: 'Player already eliminated' };
        }
        return { ok: true, action: { type: 'resign', slotIndex } };
    },
    getKvNamespace: env => env.WARFRONT_KV,
    kvKeyPrefix: 'wf_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
    onGameCompleted: async ({ record, env }) => {
        await GameStatsService.createFromKv(env.WARFRONT_KV).recordGameCompleted(record);
    }
});
