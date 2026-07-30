import { logger } from 'multiplayer-framework/shared';
import { createTickRoomMatchSession, type TickRoomMatchSession } from 'multiplayer-framework/client';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { computeVision, type VisionGrid } from '$lib/game/simulation/map/vision';
import { WarfrontRoomWebSocketClient } from '$lib/client/net/WarfrontRoomWebSocketClient';
import { WarfrontSyncClient, cloneGameState } from '$lib/client/net/WarfrontSyncClient';
import {
    applyMatchUpdateEffects,
    type MatchEffectSinks
} from '$lib/client/gameSession/matchEffects';
import { isPlayerSpectating } from '$lib/client/gameSession/warfrontSession';

const OFFLINE_MESSAGE =
    'Not connected to room worker. Run npm run dev -w warfront from the repo root and confirm the ROOM process is up.';
const GAP_LOST_MESSAGE =
    'Lost room WebSocket during play. Reconnect or restart the warfront room worker.';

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
    private core: TickRoomMatchSession<WarfrontAction> | null = null;

    constructor(hooks: MatchSessionHooks) {
        this.hooks = hooks;
    }

    submit(action: WarfrontAction): void {
        if (this.core) {
            this.core.submit(action);
            return;
        }
        this.roomClient.submitAction(action);
    }

    getState(): WarfrontState | null {
        return this.syncClient.getSnapshot().state;
    }

    async start(gameId: string, initialState: WarfrontState): Promise<void> {
        if (this.core) {
            throw new Error('MatchSession.start called twice');
        }

        this.syncClient.onStateChange((newState, prev) => this.handleAuthoritativeUpdate(newState, prev));
        this.syncClient.reset(cloneGameState(initialState));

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
        this.core?.destroy();
    }

    private handleAuthoritativeUpdate(newState: WarfrontState, prev: WarfrontState | null): void {
        const localSlotIndex = this.hooks.getLocalSlotIndex();
        this.hooks.onState(newState);
        this.hooks.onVision(computeMatchVision(newState, localSlotIndex));
        this.hooks.onRefreshSelection();

        const outcome = applyMatchUpdateEffects(
            prev,
            newState,
            localSlotIndex,
            this.hooks.effectSinks,
            this.fireThrottle
        );
        if (outcome.clearGhosts) this.hooks.onClearGhosts();
        if (outcome.showResultOverlayImmediate) this.hooks.onShowResultOverlayImmediate();
        if (outcome.scheduleResultOverlay) {
            this.hooks.onScheduleResultOverlay(outcome.scheduleResultOverlay.won);
        }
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
