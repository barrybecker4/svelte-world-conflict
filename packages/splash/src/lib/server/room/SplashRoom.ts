import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { SplashRoomEnv } from '$lib/server/room/roomEnv';
import type { GameRecord } from '$lib/server/storage/types';
import type { SplashState } from '$lib/game/entities/gameTypes';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { decorateSplashTickAction, reduceSplash } from '$lib/game/actions/reduce';
import type { SplashAction } from '$lib/game/actions/types';
import { isPaintMode } from '$lib/game/actions/types';
import { isSplashQuiescent } from '$lib/game/simulation/quiescence';
import { GameStatsService } from '$lib/server/storage/GameStatsService';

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
    validateResign(record, slotIndex) {
        if (!record.gameState || record.gameState.phase !== 'playing') {
            return { ok: false, status: 400, error: 'Game not active' };
        }
        const player = record.gameState.players.find(p => p.slotIndex === slotIndex);
        if (!player) {
            return { ok: false, status: 400, error: 'Player not found' };
        }
        return { ok: true, action: { type: 'resign', slotIndex } };
    },
    getKvNamespace: env => env.SPLASH_KV,
    kvKeyPrefix: 'splash_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
    migrateRecord(record) {
        if (record.gameState && !record.gameState.gameId) {
            record.gameState.gameId = record.gameId;
        }
    },
    onGameCompleted: async ({ record, env }) => {
        await GameStatsService.createFromKv(env.SPLASH_KV).recordGameCompleted(record);
    }
});

function parseClientAction(raw: unknown): SplashAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    const type = action.type;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;
    if (slotIndex === null) return null;

    if (type === 'paint' && isPaintMode(action.mode) && Array.isArray(action.cells)) {
        const cells = action.cells.filter((c): c is number => typeof c === 'number');
        if (cells.length === 0) return null;
        return { type: 'paint', slotIndex, mode: action.mode, cells };
    }
    if (type === 'setPaintMode' && isPaintMode(action.mode)) {
        return { type: 'setPaintMode', slotIndex, mode: action.mode };
    }

    return null;
}
