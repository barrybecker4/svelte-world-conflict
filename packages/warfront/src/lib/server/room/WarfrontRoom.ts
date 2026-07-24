import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { WarfrontRoomEnv } from '$lib/server/room/roomEnv';
import type { GameRecord } from '$lib/server/storage/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { reduceWarfront } from '$lib/game/actions/reduce';
import type { WarfrontAction } from '$lib/game/actions/types';
import { isWarfrontQuiescent } from '$lib/game/simulation/quiescence';
import { normalizeWarfrontState } from '$lib/game/maps/normalizeArena';
import { parseClientAction } from '$lib/server/room/parseClientAction';
import { GameStatsService } from '$lib/server/storage/GameStatsService';

export const WarfrontRoom = defineTickRoomDurableObject<WarfrontRoomEnv, GameRecord, WarfrontState, WarfrontAction>({
    roomName: 'WarfrontRoom',
    tickMs: WARFRONT_CONSTANTS.TICK_MS,
    reduce: reduceWarfront,
    isQuiescent: isWarfrontQuiescent,
    createTickAction: () => ({ type: 'tickFrame' }),
    parseClientAction,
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
