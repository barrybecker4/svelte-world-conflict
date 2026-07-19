import { logger } from 'multiplayer-framework/shared';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { computeVision, type VisionGrid } from '$lib/game/simulation/vision';
import { GameApiClient } from '$lib/client/net/GameApiClient';
import { WarfrontRoomWebSocketClient } from '$lib/client/net/WarfrontRoomWebSocketClient';
import { WarfrontSyncClient, cloneGameState } from '$lib/client/net/WarfrontSyncClient';
import {
    applyMatchUpdateEffects,
    type MatchEffectSinks
} from '$lib/client/gameSession/matchEffects';
import { connectWarfrontRoom, isPlayerSpectating } from '$lib/client/gameSession/warfrontSession';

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
 * Match session: room WebSocket + action sync + fog vision + FX application.
 * Arena UI (renderer, HUD) stays outside this module.
 */
export class MatchSession {
    readonly roomClient = new WarfrontRoomWebSocketClient();
    readonly syncClient = new WarfrontSyncClient();

    private hooks: MatchSessionHooks;
    private fireThrottle = { lastAt: 0 };
    private started = false;

    constructor(hooks: MatchSessionHooks) {
        this.hooks = hooks;
    }

    submit(action: WarfrontAction): void {
        this.roomClient.submitAction(action);
    }

    getState(): WarfrontState | null {
        return this.syncClient.getSnapshot().state;
    }

    async start(gameId: string, initialState: WarfrontState): Promise<void> {
        if (this.started) {
            throw new Error('MatchSession.start called twice');
        }
        this.started = true;

        this.syncClient.onStateChange((newState, prev) => this.handleAuthoritativeUpdate(newState, prev));
        this.syncClient.reset(cloneGameState(initialState));

        this.roomClient.onGameSnapshot(msg =>
            this.syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt)
        );
        this.roomClient.onGameAction(async msg => {
            const applied = this.syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
            if (!applied) {
                await this.syncClient.resyncFromRoom(id => GameApiClient.getGame(id), gameId);
            }
        });
        this.roomClient.onConnectionChange(connected => {
            this.hooks.onConnected(connected);
            if (connected) this.hooks.onRoomError(null);
        });
        this.roomClient.onError(error => {
            this.hooks.effectSinks.toast({
                message:
                    error === 'Invalid action'
                        ? 'Command rejected. If tech tree clicks do nothing, restart the warfront room worker.'
                        : error,
                variant: 'warning',
                duration: 4500,
                compact: true
            });
        });

        const localSlotIndex = this.hooks.getLocalSlotIndex();
        const connectResult = await connectWarfrontRoom({
            gameId,
            localSlotIndex,
            loadGame: GameApiClient.getGame.bind(GameApiClient),
            connectRoom: this.roomClient.connect.bind(this.roomClient),
            isRoomConnected: () => this.roomClient.isConnected()
        });
        if (connectResult.roomError) {
            this.hooks.onRoomError(connectResult.roomError);
            logger.error('[MatchSession]', connectResult.roomError);
        }
        this.roomClient.startPingInterval();
    }

    destroy(): void {
        this.roomClient.disconnect();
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
    if (!state.gameplaySettings.fogOfWar || localSlotIndex === null || isPlayerSpectating(localSlotIndex, state)) {
        return null;
    }
    return computeVision(state, localSlotIndex);
}
