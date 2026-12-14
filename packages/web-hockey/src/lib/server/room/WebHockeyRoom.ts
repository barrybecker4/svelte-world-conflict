import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { WebHockeyRoomEnv } from '#lib/server/room/roomEnv.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { reduceWebHockey } from '#lib/game/actions/reduce.js';
import type { WebHockeyAction } from '#lib/game/actions/types.js';
import { isWebHockeyQuiescent } from '#lib/game/simulation/quiescence.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { projectWebHockeyTickSnapshot } from '#lib/game/sync/projectTickSnapshot.js';

export const WebHockeyRoom = defineTickRoomDurableObject<WebHockeyRoomEnv, GameRecord, WebHockeyState, WebHockeyAction>(
    {
        roomName: 'WebHockeyRoom',
        tickMs: WEB_HOCKEY_CONSTANTS.TICK_MS,
        reduce: reduceWebHockey,
        isQuiescent: isWebHockeyQuiescent,
        createTickAction: () => ({ type: 'tickFrame' }),
        // Snapshot ticks so a missed malletSample/tick cannot leave one browser on stale
        // scores/poses until a manual requestSnapshot (ADR 0013 tickSync).
        tickSync: 'snapshot',
        // Host-only mallet inputs: peers adopt poses/scores from the next tick snapshot
        // so dropped malletSamples cannot open seq-gap freezes during active play.
        relayClientActions: false,
        projectTickSnapshot: projectWebHockeyTickSnapshot,
        parseClientAction,
        // Refresh closes the room WS briefly; don't treat that as resign. Idle presence
        // resigns abandoned seats after IDLE_PRESENCE_TIMEOUT_MS (not the whole match).
        resignOnDisconnect: false,
        idleTimeout: {
            // Presence only: defending without a held pointer sends no malletSamples, so
            // action idle false-positives as AFK. Absent seats resign individually.
            presenceMs: WEB_HOCKEY_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS,
            presenceWarnMs: WEB_HOCKEY_CONSTANTS.IDLE_PRESENCE_WARN_MS,
            absentHumanPolicy: 'resignAbsent',
            getPlayerSlots: state => state.players.map(p => p.slotIndex),
            isPresenceHuman(state, slotIndex) {
                const player = state.players.find(p => p.slotIndex === slotIndex);
                if (!player || player.isAI) return false;
                // Only active seats — eliminated humans must not keep the room in limbo
                // or force a whole-match idle finish after peers were resigned.
                return !!state.mallets[slotIndex]?.active;
            },
            isActionableHuman(state, slotIndex) {
                const player = state.players.find(p => p.slotIndex === slotIndex);
                if (!player || player.isAI || state.phase !== 'playing') return false;
                return !!state.mallets[slotIndex]?.active;
            },
            isActionIdlePhase: state => state.phase === 'playing',
            createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
        },
        validateResign(record, slotIndex) {
            if (!record.gameState || record.gameState.phase === 'finished') {
                return { ok: false, status: 400, error: 'Game not active' };
            }
            const mallet = record.gameState.mallets[slotIndex];
            if (!mallet) {
                return { ok: false, status: 400, error: 'Player not found' };
            }
            if (!mallet.active) {
                return { ok: false, status: 400, error: 'Player already eliminated' };
            }
            return { ok: true, action: { type: 'resign', slotIndex } };
        },
        getKvNamespace: env => env.WEB_HOCKEY_KV,
        kvKeyPrefix: 'wh_game:',
        getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL,
        onGameCompleted: async ({ record, env }) => {
            await GameStatsService.createFromKv(env.WEB_HOCKEY_KV).recordGameCompleted(record);
        }
    }
);

function parseClientAction(raw: unknown): WebHockeyAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    if (action.type !== 'malletSample') return null;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;
    const x = typeof action.x === 'number' ? action.x : null;
    const y = typeof action.y === 'number' ? action.y : null;
    if (slotIndex === null || x === null || y === null) return null;
    const vx = typeof action.vx === 'number' ? action.vx : 0;
    const vy = typeof action.vy === 'number' ? action.vy : 0;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { type: 'malletSample', slotIndex, x, y, vx, vy };
}
