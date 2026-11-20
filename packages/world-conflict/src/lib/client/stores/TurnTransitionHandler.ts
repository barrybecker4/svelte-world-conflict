import type { ITurnManager } from '#lib/client/stores/TurnManager.js';
import type { MoveReplayer } from '#lib/client/feedback/MoveReplayer.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { audioSystem } from '#lib/client/audio/AudioSystem.js';
import { SOUNDS } from '#lib/client/audio/sounds.js';
import type { GameStateData } from '#lib/game/entities/gameTypes.js';
import { logger } from 'multiplayer-framework/shared';

export interface TurnTransitionHandlerDeps {
    moveReplayer: MoveReplayer;
    playerSlotIndex: number;
    turnManager: ITurnManager;
    applyStateToStores: (cleanState: GameStateData) => void;
    updateUiState: (cleanState: GameStateData) => void;
    showEliminationBanner: (playerSlotIndex: number) => void;
    isDestroyed: () => boolean;
    isSuperseded: (state: GameStateData) => boolean;
    setReplayingMoves: (value: boolean) => void;
    getOnTurnReadyCallback: () => ((gameState: GameStateData) => void) | null;
    getTriggerAiProcessingCallback: () => (() => Promise<void>) | null;
}

/**
 * Handles turn transitions, replay, and "your turn" / AI trigger.
 * Receives callbacks from GameStateUpdater so it does not depend on Svelte stores.
 */
export class TurnTransitionHandler {
    private lastTriggeredAiTurnKey: string | null = null;

    constructor(private deps: TurnTransitionHandlerDeps) {}

    async showMyTurnBanner(cleanState: GameStateData): Promise<void> {
        this.deps.turnManager.clearReplayBannerTracking();
        await this.deps.turnManager.transitionToPlayer(cleanState.currentPlayerSlot, cleanState);
        this.deps.updateUiState(cleanState);
        audioSystem.playSound(SOUNDS.GAME_STARTED);

        await new Promise<void>(resolve => {
            setTimeout(() => resolve(), GAME_CONSTANTS.BANNER_TIME + 100);
        });

        this.deps.turnManager.onBannerComplete();
        if (this.deps.isSuperseded(cleanState)) return;
        this.deps.turnManager.enableHighlighting();

        const onTurnReady = this.deps.getOnTurnReadyCallback();
        if (onTurnReady) {
            onTurnReady(cleanState);
        }
    }

    triggerAiIfNeeded(cleanState: GameStateData): void {
        const currentPlayer = cleanState.players.find(p => p.slotIndex === cleanState.currentPlayerSlot);
        const isAiPlayer = currentPlayer?.isAI;

        const triggerAi = this.deps.getTriggerAiProcessingCallback();
        if (!isAiPlayer || !triggerAi) return;

        const key = `${cleanState.turnNumber ?? 0}-${cleanState.currentPlayerSlot}`;
        if (this.lastTriggeredAiTurnKey === key) return;
        this.lastTriggeredAiTurnKey = key;

        triggerAi().catch(error => {
            logger.error('Error triggering AI processing:', error);
        });
    }

    async handleOtherPlayerMove(
        cleanState: GameStateData,
        updatedState: GameStateData,
        currentState: GameStateData,
        previousPlayerSlot: number,
        isNewTurn: boolean,
        isNowMyTurn: boolean,
        newlyEliminatedThisTurn: number[],
        replayAfterOurEndTurn: boolean,
        replayAlreadyHandled = false
    ): Promise<void> {
        if (!replayAlreadyHandled) {
            this.deps.turnManager.hideBanner();
            if (!replayAfterOurEndTurn) {
                await this.deps.turnManager.showReplayBannerForPlayer(previousPlayerSlot);
            }
            if (this.deps.isDestroyed()) return;
            this.deps.setReplayingMoves(true);
            await this.deps.moveReplayer.replayMoves(cleanState, currentState);
            this.deps.setReplayingMoves(false);
            this.deps.turnManager.setReplayingPlayerSlot(null);
        }
        if (this.deps.isDestroyed()) return;
        this.deps.turnManager.updateGameState(cleanState);
        this.deps.applyStateToStores(cleanState);

        for (const playerSlotIndex of newlyEliminatedThisTurn) {
            this.deps.showEliminationBanner(playerSlotIndex);
        }

        if (isNewTurn && isNowMyTurn) {
            this.deps.turnManager.ensureBannerWillShowFor(cleanState.currentPlayerSlot);
            await this.showMyTurnBanner(cleanState);
            if (this.deps.isDestroyed()) return;
        } else if (isNewTurn) {
            this.deps.turnManager.hideBanner();
            this.deps.turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
            this.deps.updateUiState(cleanState);
        }
    }

    async handleDirectTurnTransitionToMe(cleanState: GameStateData): Promise<void> {
        this.deps.turnManager.ensureBannerWillShowFor(cleanState.currentPlayerSlot);
        await this.showMyTurnBanner(cleanState);
        if (this.deps.isDestroyed() || this.deps.isSuperseded(cleanState)) return;
        this.deps.applyStateToStores(cleanState);
    }

    handleTurnTransitionToOtherPlayer(cleanState: GameStateData): void {
        this.deps.turnManager.updateGameState(cleanState);
        this.deps.turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
        this.deps.applyStateToStores(cleanState);
        // AI turns are driven server-side (end-turn + gameAction stream). process-ai is only
        // for the initial load when the first player is AI (see GameController.startInitialTurn).
    }

    handleLocalPlayerMove(cleanState: GameStateData): void {
        this.deps.turnManager.updateGameState(cleanState);
        this.deps.applyStateToStores(cleanState);
    }
}
