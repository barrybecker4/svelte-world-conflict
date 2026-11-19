import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { SplashRoomEnv } from '#lib/server/room/roomEnv.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { decorateSplashTickAction, reduceSplash } from '#lib/game/actions/reduce.js';
import type { SplashAction } from '#lib/game/actions/types.js';
import { isSplashQuiescent } from '#lib/game/simulation/quiescence.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { parseClientAction } from '#lib/server/room/parseClientAction.js';
import { validateResign } from '#lib/server/room/validateResign.js';
import { resolvePlayMode } from '#lib/game/playMode.js';

export const SplashRoom = defineTickRoomDurableObject<
    SplashRoomEnv,
    GameRecord,
    SplashState,
    SplashAction
>({
    roomName: 'SplashRoom',
    tickMs: SPLASH_CONSTANTS.TICK_MS,
    reduce: reduceSplash,
    isQuiescent: isSplashQuiescent,
    createTickAction: () => ({ type: 'tickFrame' }),
    decorateTickAction: decorateSplashTickAction,
    parseClientAction,
    idleTimeout: {
        presenceMs: SPLASH_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
        actionMs: SPLASH_CONSTANTS.IDLE_ACTION_TIMEOUT_MS,
        getPlayerSlots: state => state.players.map(p => p.slotIndex),
        isPresenceHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            return !!player && !player.isAI;
        },
        isActionableHuman(state, slotIndex) {
            const player = state.players.find(p => p.slotIndex === slotIndex);
            return !!player && !player.isAI && state.phase === 'playing';
        },
        isActionIdlePhase: state => state.phase === 'playing',
        createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
    },
    validateResign,
    getKvNamespace: env => env.SPLASH_KV,
    kvKeyPrefix: 'splash_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
    migrateRecord(record) {
        if (record.gameState && !record.gameState.gameId) {
            record.gameState.gameId = record.gameId;
        }
        if (record.status === 'ACTIVE' && !record.playMode) {
            record.playMode = resolvePlayMode(record.players);
        }
        // Older ACTIVE matches may predate paintIndicator on seats.
        if (record.gameState?.seats) {
            for (const seat of record.gameState.seats) {
                if (!seat.paintIndicator) {
                    seat.paintIndicator = {
                        cell: 0,
                        mode: seat.paintMode ?? 'build',
                        active: false
                    };
                }
            }
        }
    },
    onGameCompleted: async ({ record, env }) => {
        await GameStatsService.createFromKv(env.SPLASH_KV).recordGameCompleted(record);
    }
});
