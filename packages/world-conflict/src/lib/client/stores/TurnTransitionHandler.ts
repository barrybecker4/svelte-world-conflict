import { turnManager } from '$lib/game/mechanics/TurnManager';
import type { MoveReplayer } from '$lib/client/feedback/MoveReplayer';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { audioSystem } from '$lib/client/audio/AudioSystem';
import { SOUNDS } from '$lib/client/audio/sounds';
import type { GameStateData } from '$lib/game/entities/gameTypes';
import { logger } from 'multiplayer-framework/shared';

export interface TurnTransitionHandlerDeps {
    moveReplayer: MoveReplayer;
    playerSlotIndex: number;
    applyStateToStores: (cleanState: GameStateData) => void;
    updateUiState: (cleanState: GameStateData) => void;
    showEliminationBanner: (playerSlotIndex: number) => void;
    isDestroyed: () => boolean;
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
        turnManager.clearReplayBannerTracking();
        await turnManager.transitionToPlayer(cleanState.currentPlayerSlot, cleanState);
        this.deps.updateUiState(cleanState);
        audioSystem.playSound(SOUNDS.GAME_STARTED);

        await new Promise<void>(resolve => {
            setTimeout(() => resolve(), GAME_CONSTANTS.BANNER_TIME + 100);
        });

        turnManager.onBannerComplete();
        turnManager.enableHighlighting();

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
            turnManager.hideBanner();
            if (!replayAfterOurEndTurn) {
                await turnManager.showReplayBannerForPlayer(previousPlayerSlot);
            }
            if (this.deps.isDestroyed()) return;
            this.deps.setReplayingMoves(true);
            await this.deps.moveReplayer.replayMoves(cleanState, currentState);
            this.deps.setReplayingMoves(false);
            turnManager.setReplayingPlayerSlot(null);
        }
        if (this.deps.isDestroyed()) return;
        turnManager.updateGameState(cleanState);
        this.deps.applyStateToStores(cleanState);

        for (const playerSlotIndex of newlyEliminatedThisTurn) {
            this.deps.showEliminationBanner(playerSlotIndex);
        }

        if (isNewTurn && isNowMyTurn) {
            turnManager.ensureBannerWillShowFor(cleanState.currentPlayerSlot);
            await this.showMyTurnBanner(cleanState);
            if (this.deps.isDestroyed()) return;
        } else if (isNewTurn) {
            turnManager.hideBanner();
            turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
            this.deps.updateUiState(cleanState);
            this.triggerAiIfNeeded(cleanState);
        }
    }

    async handleDirectTurnTransitionToMe(cleanState: GameStateData): Promise<void> {
        turnManager.ensureBannerWillShowFor(cleanState.currentPlayerSlot);
        await this.showMyTurnBanner(cleanState);
        if (this.deps.isDestroyed()) return;
        this.deps.applyStateToStores(cleanState);
    }

    handleTurnTransitionToOtherPlayer(cleanState: GameStateData): void {
        turnManager.updateGameState(cleanState);
        turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
        this.deps.updateUiState(cleanState);
        this.deps.applyStateToStores(cleanState);
        this.triggerAiIfNeeded(cleanState);
    }

    handleLocalPlayerMove(cleanState: GameStateData): void {
        turnManager.updateGameState(cleanState);
        this.deps.applyStateToStores(cleanState);
    }
}
