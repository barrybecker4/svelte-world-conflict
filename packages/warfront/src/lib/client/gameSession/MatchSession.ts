import { getRoomConnectionErrorCopy } from 'shared-ui';
import { logger } from 'multiplayer-framework/shared';
import { createTickRoomMatchSession, type TickRoomMatchSession } from 'multiplayer-framework/client';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { computeVision, type VisionGrid } from '#lib/game/simulation/map/vision.js';
import { WarfrontRoomWebSocketClient } from '#lib/client/net/WarfrontRoomWebSocketClient.js';
import { WarfrontSyncClient, cloneGameState, getLastCloneMs } from '#lib/client/net/WarfrontSyncClient.js';
import {
    applyMatchUpdateEffects,
    type AlertLocation,
    type MatchEffectSinks
} from '#lib/client/gameSession/matchEffects.js';
import { isPlayerSpectating } from '#lib/client/gameSession/warfrontSession.js';
import { createLocalWarfrontSession, type LocalWarfrontSession } from '#lib/client/gameSession/localWarfrontSession.js';
import { startLocalPerfDiagnostics, type LocalPerfDiagnostics } from '#lib/client/gameSession/localPerfDiagnostics.js';
import type { WarfrontPlayMode } from '#lib/game/playMode.js';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

const { offlineMessage: OFFLINE_MESSAGE, gapLostMessage: GAP_LOST_MESSAGE } = getRoomConnectionErrorCopy({
    workspacePackage: 'warfront',
    workerLabel: 'Warfront',
    localHost: ROOM_WORKER_CONFIG.localHost ?? 'localhost:8793'
});

export interface MatchSessionHooks {
    getLocalSlotIndex: () => number | null;
    onState: (state: WarfrontState) => void;
    onVision: (vision: VisionGrid | null) => void;
    onConnected: (connected: boolean) => void;
    onRoomError: (error: string | null) => void;
    onClearGhosts: () => void;
    onRefreshSelection: () => void;
    onShowResultOverlayImmediate: () => void;
    onScheduleResultOverlay: (won: boolean) => void;
    /** Local HQ alert just opened. The shell pulses the minimap; the camera stays put. */
    onHqUnderAttack: () => void;
    /** An outlying (non-HQ) structure alert just opened at this location. */
    onStructureUnderAttack: (location: AlertLocation) => void;
    /** Called when a local (browser-authoritative) match finishes. */
    onLocalFinished?: (state: WarfrontState) => void;
    /** Optional Pixi frame timing for local stall diagnostics. */
    getLastFrameMs?: () => number;
    effectSinks: MatchEffectSinks;
}

/**
 * Warfront match shell: Tick Room Match Session + fog vision + FX.
 * Arena UI (renderer, HUD) stays outside this module.
 */
export class MatchSession {
    readonly roomClient = new WarfrontRoomWebSocketClient();
    readonly syncClient = new WarfrontSyncClient();

    private hooks: MatchSessionHooks;
    private fireThrottle = { lastAt: 0 };
    private hqAlert = { lastAt: 0 };
    private structureAlert = { lastAt: 0 };
    private core: TickRoomMatchSession<WarfrontAction> | null = null;
    private localSession: LocalWarfrontSession | null = null;
    private localPerf: LocalPerfDiagnostics | null = null;
    private playMode: WarfrontPlayMode = 'room';

    constructor(hooks: MatchSessionHooks) {
        this.hooks = hooks;
    }

    get isLocal(): boolean {
        return this.playMode === 'local';
    }

    submit(action: WarfrontAction): void {
        if (this.localSession) {
            this.localSession.submit(action);
            return;
        }
        if (this.core) {
            this.core.submit(action);
            return;
        }
        this.roomClient.submitAction(action);
    }

    getState(): WarfrontState | null {
        return this.syncClient.getSnapshot().state;
    }

    async start(gameId: string, initialState: WarfrontState, playMode: WarfrontPlayMode = 'room'): Promise<void> {
        if (this.core || this.localSession) {
            throw new Error('MatchSession.start called twice');
        }

        this.playMode = playMode;
        this.syncClient.onStateChange((newState, prev) => this.handleAuthoritativeUpdate(newState, prev));
        this.syncClient.reset(cloneGameState(initialState));

        if (playMode === 'local') {
            this.hooks.onConnected(true);
            this.localPerf = startLocalPerfDiagnostics({
                getLastCloneMs,
                getLastFrameMs: () => this.hooks.getLastFrameMs?.() ?? 0
            });
            this.localSession = createLocalWarfrontSession({
                sync: this.syncClient,
                onFinished: state => this.hooks.onLocalFinished?.(state),
                onTickTiming: sample => this.localPerf?.noteTick(sample)
            });
            if (initialState.phase !== 'finished') {
                this.localSession.start();
            }
            return;
        }

        this.roomClient.onError(error => {
            this.hooks.effectSinks.toast({
                message:
                    error === 'Invalid action'
                        ? 'Command rejected. If new actions fail after an update, restart the warfront room worker.'
                        : error,
                variant: 'warning',
                duration: 4500,
                compact: true
            });
        });

        this.core = createTickRoomMatchSession({
            room: this.roomClient,
            sync: this.syncClient,
            offlineMessage: OFFLINE_MESSAGE,
            gapLostMessage: GAP_LOST_MESSAGE,
            onConnected: connected => this.hooks.onConnected(connected),
            onRoomError: error => {
                if (error) {
                    logger.error('[MatchSession]', error);
                }
                this.hooks.onRoomError(error);
            }
        });

        await this.core.start(gameId, this.hooks.getLocalSlotIndex());
    }

    destroy(): void {
        this.localSession?.destroy();
        this.localSession = null;
        this.localPerf?.stop();
        this.localPerf = null;
        this.core?.destroy();
        this.core = null;
    }

    private handleAuthoritativeUpdate(newState: WarfrontState, prev: WarfrontState | null): void {
        const localSlotIndex = this.hooks.getLocalSlotIndex();
        this.hooks.onState(newState);

        const visionStart = performance.now();
        const vision = computeMatchVision(newState, localSlotIndex);
        this.localPerf?.noteVisionMs(performance.now() - visionStart);
        this.hooks.onVision(vision);
        this.hooks.onRefreshSelection();

        const outcome = applyMatchUpdateEffects(
            prev,
            newState,
            localSlotIndex,
            this.hooks.effectSinks,
            this.fireThrottle,
            this.hqAlert,
            this.structureAlert
        );
        if (outcome.clearGhosts) this.hooks.onClearGhosts();
        if (outcome.showResultOverlayImmediate) this.hooks.onShowResultOverlayImmediate();
        if (outcome.scheduleResultOverlay) {
            this.hooks.onScheduleResultOverlay(outcome.scheduleResultOverlay.won);
        }
        if (outcome.hqUnderAttack) this.hooks.onHqUnderAttack();
        if (outcome.structureUnderAttack) this.hooks.onStructureUnderAttack(outcome.structureUnderAttack);
    }
}

export function computeMatchVision(state: WarfrontState, localSlotIndex: number | null): VisionGrid | null {
    if (
        !state.gameplaySettings.fogOfWar ||
        state.phase === 'finished' ||
        localSlotIndex === null ||
        isPlayerSpectating(localSlotIndex, state)
    ) {
        return null;
    }
    return computeVision(state, localSlotIndex);
}
