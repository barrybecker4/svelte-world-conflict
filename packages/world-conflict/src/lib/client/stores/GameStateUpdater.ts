import type { Writable } from 'svelte/store';
import { turnManager } from '$lib/game/mechanics/TurnManager';
import type { MoveSystem } from '$lib/game/mechanics/MoveSystem';
import { MoveReplayer } from '$lib/client/feedback/MoveReplayer';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { audioSystem } from '$lib/client/audio/AudioSystem';
import { SOUNDS } from '$lib/client/audio/sounds';
import type { GameStateData, Player, Region } from '$lib/game/entities/gameTypes';
import { PlayerEliminationService } from '$lib/game/mechanics/PlayerEliminationService';
import { clearBattleState } from '$lib/game/utils/GameStateUtils';
import { checkGameEnd } from '$lib/game/mechanics/endGameLogic';
import { logger } from 'multiplayer-framework/shared';

/**
 * Manages WebSocket game state updates with proper queuing and orchestration.
 *
 * Handles the complex flow of:
 * - Queuing multiple rapid updates
 * - Turn transition detection and banner coordination
 * - Elimination detection and banner display
 * - Move replay for other players' actions (timing handled by MoveReplayer)
 * - Audio feedback
 */
export class GameStateUpdater {
    private updateQueue: GameStateData[] = [];
    private isProcessingUpdate = false;
    private lastRawState: GameStateData | null = null; // Track raw state without overrides
    private onTurnReadyCallback: ((gameState: GameStateData) => void) | null = null;
    private isBattleInProgressCallback: (() => boolean) | null = null;
    private triggerAiProcessingCallback: (() => Promise<void>) | null = null;
    private lastTriggeredAiTurnKey: string | null = null; // 'turnNumber-currentPlayerSlot' to avoid duplicate process-ai calls
    private static isReplayingMoves = false; // Global flag to prevent state contamination during AI replay

    constructor(
        private gameStateStore: Writable<GameStateData | null>,
        private regionsStore: Writable<Region[]>,
        private playersStore: Writable<Player[]>,
        private eliminationBannersStore: Writable<number[]>,
        private playerSlotIndex: number,
        private getMoveSystem: () => MoveSystem | null,
        private moveReplayer: MoveReplayer,
        private showEliminationBanner: (playerSlotIndex: number) => void
    ) {}

    /**
     * Initialize with the initial game state (call after loading from server)
     */
    initializeWithState(initialState: GameStateData): void {
        this.lastRawState = clearBattleState(initialState);
    }

    /**
     * Set callback to be called when player's turn is ready for interaction
     */
    setOnTurnReadyCallback(callback: (gameState: GameStateData) => void): void {
        this.onTurnReadyCallback = callback;
    }

    /**
     * Set callback to check if a battle is currently in progress
     */
    setIsBattleInProgressCallback(callback: () => boolean): void {
        this.isBattleInProgressCallback = callback;
    }

    /**
     * Set callback to trigger AI processing when turn changes to AI player
     */
    setTriggerAiProcessingCallback(callback: () => Promise<void>): void {
        this.triggerAiProcessingCallback = callback;
    }

    /**
     * Check for player eliminations and show banners immediately
     */
    private checkForEliminations(gameState: GameStateData): void {
        const eliminatedPlayers = PlayerEliminationService.checkForEliminations(gameState);

        // Show elimination banners for each eliminated player
        for (const playerSlotIndex of eliminatedPlayers) {
            this.showEliminationBanner(playerSlotIndex);
        }
    }

    /**
     * Apply game state to all stores
     */
    private applyStateToStores(cleanState: GameStateData): void {
        this.gameStateStore.set(cleanState);
        this.regionsStore.set(cleanState.regions || []);
        this.playersStore.set(cleanState.players || []);
    }

    /**
     * Update UI state with current player slot and turn number
     */
    private updateUiState(cleanState: GameStateData): void {
        this.gameStateStore.update(state =>
            state
                ? {
                      ...state,
                      currentPlayerSlot: cleanState.currentPlayerSlot,
                      turnNumber: cleanState.turnNumber
                  }
                : state
        );
    }

    /**
     * Show "your turn" banner and wait for it to complete
     */
    private async showMyTurnBanner(cleanState: GameStateData): Promise<void> {
        turnManager.clearReplayBannerTracking();
        await turnManager.transitionToPlayer(cleanState.currentPlayerSlot, cleanState);
        this.updateUiState(cleanState);
        audioSystem.playSound(SOUNDS.GAME_STARTED);

        // Wait for banner to complete
        await new Promise<void>(resolve => {
            setTimeout(() => resolve(), GAME_CONSTANTS.BANNER_TIME + 100);
        });

        turnManager.onBannerComplete();
        turnManager.enableHighlighting();

        if (this.onTurnReadyCallback) {
            this.onTurnReadyCallback(cleanState);
        }
    }

    /**
     * Trigger AI processing if the current player is AI.
     * Only triggers once per (turnNumber, currentPlayerSlot) to avoid duplicate process-ai calls.
     */
    private triggerAiIfNeeded(cleanState: GameStateData): void {
        const currentPlayer = cleanState.players.find(p => p.slotIndex === cleanState.currentPlayerSlot);
        const isAiPlayer = currentPlayer?.isAI;

        if (!isAiPlayer || !this.triggerAiProcessingCallback) return;

        const key = `${cleanState.turnNumber ?? 0}-${cleanState.currentPlayerSlot}`;
        if (this.lastTriggeredAiTurnKey === key) return;
        this.lastTriggeredAiTurnKey = key;

        this.triggerAiProcessingCallback().catch(error => {
            logger.error('Error triggering AI processing:', error);
        });
    }

    /**
     * Handle other player's move with replay and optional turn transition
     * Elimination banners for players eliminated during this turn are shown after playback.
     */
    private async handleOtherPlayerMove(
        cleanState: GameStateData,
        updatedState: GameStateData,
        currentState: GameStateData,
        previousPlayerSlot: number,
        isNewTurn: boolean,
        isNowMyTurn: boolean,
        newlyEliminatedThisTurn: number[]
    ): Promise<void> {
        // Show replay banner for the player who made the move
        await turnManager.showReplayBannerForPlayer(previousPlayerSlot);

        // Set flag to prevent animation states from contaminating game state
        GameStateUpdater.isReplayingMoves = true;
        // Use cleanState which preserves turnMoves and other replay data
        await this.moveReplayer.replayMoves(cleanState, currentState);
        GameStateUpdater.isReplayingMoves = false;

        turnManager.updateGameState(cleanState);
        this.applyStateToStores(cleanState);

        // Show elimination banners at end of turn playback (not at start)
        for (const playerSlotIndex of newlyEliminatedThisTurn) {
            this.showEliminationBanner(playerSlotIndex);
        }

        if (isNewTurn && isNowMyTurn) {
            await this.showMyTurnBanner(cleanState);
        } else if (isNewTurn) {
            turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
            this.updateUiState(cleanState);
            this.triggerAiIfNeeded(cleanState);
        }
    }

    /**
     * Handle direct turn transition to local player (no other player moves to replay)
     */
    private async handleDirectTurnTransitionToMe(cleanState: GameStateData): Promise<void> {
        await this.showMyTurnBanner(cleanState);
        this.applyStateToStores(cleanState);
    }

    /**
     * Handle turn transition to another player (when local player ends turn)
     */
    private handleTurnTransitionToOtherPlayer(cleanState: GameStateData): void {
        turnManager.updateGameState(cleanState);
        turnManager.updatePlayerSlotTracking(cleanState.currentPlayerSlot);
        this.updateUiState(cleanState);
        this.applyStateToStores(cleanState);
        this.triggerAiIfNeeded(cleanState);
    }

    /**
     * Handle local player's own move (already animated by BattleManager)
     */
    private handleLocalPlayerMove(cleanState: GameStateData): void {
        turnManager.updateGameState(cleanState);
        this.applyStateToStores(cleanState);
    }

    /**
     * Return true if we should skip processing (retry later)
     */
    private shouldSkipUpdate(): boolean {
        if (this.updateQueue.length === 0) return true;
        if (!this.lastRawState) return true;
        if (this.isBattleInProgressCallback?.()) return true;
        return false;
    }

    /**
     * Return true if this update is stale (older turn than current)
     */
    private isStaleUpdate(currentState: GameStateData | null, cleanState: GameStateData): boolean {
        return !!(currentState && cleanState.turnNumber < currentState.turnNumber);
    }

    /**
     * Context for deciding how to handle an update (turn transitions, replay, eliminations)
     */
    private getUpdateContext(
        currentState: GameStateData | null,
        cleanState: GameStateData,
        updatedState: GameStateData
    ): {
        isNewTurn: boolean;
        previousPlayerSlot: number | undefined;
        isOtherPlayerMove: boolean;
        isNowMyTurn: boolean;
        willReplayTurn: boolean;
        newlyEliminatedThisTurn: number[];
    } {
        const playerChanged = !!(currentState && updatedState.currentPlayerSlot !== currentState.currentPlayerSlot);
        const turnNumberIncreased = !!(currentState && updatedState.turnNumber > currentState.turnNumber);
        const isNewTurn = playerChanged || turnNumberIncreased;
        const previousPlayerSlot = currentState?.currentPlayerSlot;
        const isOtherPlayerMove = previousPlayerSlot !== undefined && previousPlayerSlot !== this.playerSlotIndex;
        const isNowMyTurn = cleanState.currentPlayerSlot === this.playerSlotIndex;

        const hasTurnMovesToReplay = !!(cleanState.turnMoves && cleanState.turnMoves.length > 0);
        const turnMovesFromOtherPlayer =
            hasTurnMovesToReplay && previousPlayerSlot !== undefined && previousPlayerSlot !== this.playerSlotIndex;
        const willReplayTurn = (isOtherPlayerMove || turnMovesFromOtherPlayer) && previousPlayerSlot !== undefined;

        const eliminatedInNewState = PlayerEliminationService.checkForEliminations(cleanState);
        const eliminatedInOldState = new Set(
            currentState ? PlayerEliminationService.checkForEliminations(currentState) : []
        );
        const newlyEliminatedThisTurn = eliminatedInNewState.filter(slot => !eliminatedInOldState.has(slot));

        return {
            isNewTurn,
            previousPlayerSlot,
            isOtherPlayerMove,
            isNowMyTurn,
            willReplayTurn,
            newlyEliminatedThisTurn
        };
    }

    /**
     * Apply game-end state to stores and schedule next update
     */
    private applyGameEndState(cleanState: GameStateData): void {
        this.checkForEliminations(cleanState);
        this.gameStateStore.set(cleanState);
        this.regionsStore.set(cleanState.regions || []);
        this.playersStore.set(cleanState.players || []);
        this.lastRawState = cleanState;
        this.isProcessingUpdate = false;
        this.processNextUpdate();
    }

    /**
     * Handle WebSocket game state updates
     * Updates are queued to ensure banners complete before next update
     */
    handleGameStateUpdate(updatedState: GameStateData) {
        this.updateQueue.push(updatedState);
        if (!this.isProcessingUpdate) {
            this.processNextUpdate();
        }
    }

    /**
     * Process queued updates one at a time.
     * Banner sequencing: show other player's banner first, replay moves, then "your turn" when applicable.
     */
    private async processNextUpdate() {
        if (this.shouldSkipUpdate()) {
            if (this.updateQueue.length === 0) this.isProcessingUpdate = false;
            else if (!this.lastRawState || this.isBattleInProgressCallback?.()) {
                setTimeout(() => this.processNextUpdate(), 100);
            }
            return;
        }

        this.isProcessingUpdate = true;
        const updatedState = this.updateQueue.shift();
        if (!updatedState) {
            this.isProcessingUpdate = false;
            this.processNextUpdate();
            return;
        }

        const currentState = this.lastRawState;
        const cleanState = clearBattleState(updatedState);

        if (this.isStaleUpdate(currentState, cleanState)) {
            this.isProcessingUpdate = false;
            this.processNextUpdate();
            return;
        }

        const gameEndResult = checkGameEnd(cleanState, cleanState.players || []);
        if (gameEndResult.isGameEnded) {
            cleanState.endResult = gameEndResult.winner;
            this.applyGameEndState(cleanState);
            return;
        }

        const ctx = this.getUpdateContext(currentState, cleanState, updatedState);

        if (!ctx.willReplayTurn) {
            this.checkForEliminations(cleanState);
        }

        if (ctx.willReplayTurn && ctx.previousPlayerSlot !== undefined) {
            await this.handleOtherPlayerMove(
                cleanState,
                updatedState,
                currentState!,
                ctx.previousPlayerSlot,
                ctx.isNewTurn,
                ctx.isNowMyTurn,
                ctx.newlyEliminatedThisTurn
            );
        } else if (ctx.isNewTurn && ctx.isNowMyTurn) {
            await this.handleDirectTurnTransitionToMe(cleanState);
        } else if (ctx.isNewTurn) {
            this.handleTurnTransitionToOtherPlayer(cleanState);
        } else {
            this.handleLocalPlayerMove(cleanState);
        }

        this.getMoveSystem()?.updateGameState(cleanState);
        this.lastRawState = cleanState;
        this.processNextUpdate();
    }

    /**
     * Check if we're currently replaying AI moves
     * Used to prevent animation states from contaminating game state
     */
    static isCurrentlyReplayingMoves(): boolean {
        return GameStateUpdater.isReplayingMoves;
    }
}
