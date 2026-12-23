import { get, writable } from 'svelte/store';
import { audioSystem } from '#lib/client/audio/AudioSystem.js';
import type { Player, GameStateData } from '#lib/game/entities/gameTypes.js';
import { useGameWebSocket } from '#lib/client/composables/useGameWebsocket.js';
import { WorldConflictSyncClient } from '#lib/client/sync/WorldConflictSyncClient.js';
import type { WorldConflictAction } from '#lib/game/actions/types.js';
import { ModalManager } from './ModalManager';
import { GameApiClient } from './GameApiClient';
import { UndoManager } from './UndoManager';
import { MoveQueue } from './MoveQueue';
import { LocalMoveExecutor } from './LocalMoveExecutor';
import { TutorialCoordinator } from './TutorialCoordinator';
import { TurnTimerCoordinator } from './TurnTimerCoordinator';
import { BattleCoordinator } from './BattleCoordinator';
import { MoveUICoordinator } from './MoveUICoordinator';
import { GameEndCoordinator } from './GameEndCoordinator';
import { GameState } from '#lib/game/state/GameState.js';
import { BuildCommand } from '#lib/game/commands/BuildCommand.js';
import { CommandProcessor } from '#lib/game/commands/CommandProcessor.js';
import { logger } from 'multiplayer-framework/shared';
import { withCommittedTurnStats } from '#lib/client/rendering/animationFrameState.js';
import { CANCEL } from '#lib/game/mechanics/moveConstants.js';

/**
 * Single controller that manages all game logic
 * The component just renders based on this controller's state
 */
export class GameController {
    // Managers
    private modalManager: ModalManager;
    private apiClient: GameApiClient;
    private websocket: ReturnType<typeof useGameWebSocket>;
    private gameStore: any;
    private undoManager: UndoManager;
    private moveQueue: MoveQueue;
    private localExecutor: LocalMoveExecutor;

    // Coordinators
    private tutorialCoordinator: TutorialCoordinator;
    private turnTimerCoordinator: TurnTimerCoordinator;
    private battleCoordinator: BattleCoordinator;
    private moveUICoordinator: MoveUICoordinator;
    private gameEndCoordinator: GameEndCoordinator;

    // State
    private lastTurnNumber: number = -1;
    private readonly playerSlotIndex: number;
    private boundBattleStateHandler: ((event: Event) => void) | null = null;
    private pendingEndTurn: boolean = false;
    private battleProgressUnsubscribe: (() => void) | null = null;
    private endTurnInProgressStore = writable(false);
    /** True after we have been connected once; used to detect reconnect and refetch state so "your turn" is not missed. */
    private hadConnectedOnce = false;
    private connectionUnsubscribe: (() => void) | null = null;
    private visibilityHandler: (() => void) | null = null;
    private syncClient = new WorldConflictSyncClient();
    private endTurnInProgressFlag = false;

    constructor(
        private gameId: string,
        private playerId: string,
        gameStore: any
    ) {
        this.gameStore = gameStore;
        this.playerSlotIndex = parseInt(playerId);

        // Initialize managers
        this.modalManager = new ModalManager();
        this.apiClient = new GameApiClient(gameId);
        this.undoManager = new UndoManager();
        this.moveQueue = new MoveQueue();
        this.localExecutor = new LocalMoveExecutor();

        // Initialize coordinators
        this.tutorialCoordinator = new TutorialCoordinator(playerId);
        this.turnTimerCoordinator = new TurnTimerCoordinator(playerId, () => this.endTurn());
        this.battleCoordinator = new BattleCoordinator(playerId, gameStore, this.undoManager, this.moveQueue);
        this.moveUICoordinator = new MoveUICoordinator(gameStore, this.modalManager);
        this.gameEndCoordinator = new GameEndCoordinator(
            gameId,
            playerId,
            this.modalManager,
            this.turnTimerCoordinator,
            updater => gameStore.gameState.update(updater)
        );

        this.syncClient.onStateChange((state, prev, action) => {
            this.handleSyncStateChange(state, prev, action);
        });

        this.websocket = useGameWebSocket(
            gameId,
            {
                onGameSnapshot: msg => {
                    this.syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);
                },
                onGameAction: async msg => {
                    const applied = this.syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
                    if (!applied) {
                        await this.syncClient.resyncFromRoom(async () => this.apiClient.getGameState(), this.gameId);
                    }
                }
            },
            playerId
        );

        this.connectionUnsubscribe = this.websocket.getConnectedStore().subscribe(connected => {
            if (connected) {
                if (this.hadConnectedOnce) {
                    this.refetchGameStateAfterReconnect();
                } else {
                    this.hadConnectedOnce = true;
                }
            }
        });

        gameStore.setOnTurnReadyCallback((gameState: GameStateData) => {
            this.turnTimerCoordinator.handleTurnChange(gameState);
        });
    }

    /**
     * Refetch latest game state from the server so we don't miss "your turn".
     * Called after WebSocket reconnect and when the tab becomes visible.
     */
    private refetchGameState(): void {
        const currentState = get(this.gameStore.gameState) as GameStateData | null;
        if (!currentState) return;

        this.apiClient
            .getGameState()
            .then(async data => {
                if (data?.worldConflictState) {
                    await this.syncClient.resyncFromRoom(async () => data, this.gameId);
                    const refetchedState = data.worldConflictState;
                    if (refetchedState.currentPlayerSlot !== this.playerSlotIndex) {
                        this.moveQueue.clear();
                        this.undoManager.reset();
                    }
                }
            })
            .catch(err => {
                logger.error('Refetch game state failed:', err);
            });
    }

    /**
     * After WebSocket reconnect, fetch latest game state so we don't miss "your turn"
     * (e.g. if the tab was in background when the previous player ended their turn).
     */
    private refetchGameStateAfterReconnect(): void {
        this.refetchGameState();
    }

    /**
     * Set up a visibility-change handler that refetches game state whenever the tab
     * becomes visible. This catches missed WebSocket notifications (e.g. when the tab
     * was hidden and the WebSocket was disconnected, or when the notification failed
     * silently on the server side). The refetch is independent of WebSocket reconnection
     * so it works even when reconnection is slow or fails.
     */
    private setupVisibilityRefetch(): void {
        if (typeof document === 'undefined') return;

        this.visibilityHandler = () => {
            if (!document.hidden) {
                this.refetchGameState();
            }
        };
        document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    /**
     * Apply authoritative state from action-sync client.
     */
    private handleSyncStateChange(
        state: GameStateData,
        prev: GameStateData | null,
        action?: WorldConflictAction
    ): void {
        if (state.turnNumber !== undefined && state.turnNumber !== this.lastTurnNumber) {
            this.lastTurnNumber = state.turnNumber;
            if (!this.endTurnInProgressFlag && state.currentPlayerSlot !== this.playerSlotIndex) {
                this.undoManager.reset();
                this.moveQueue.clear();
            }
        }

        if (action) {
            if (this.endTurnInProgressFlag) return;
            if (prev) {
                this.gameStore.handleGameAction(prev, state, action);
            }
            return;
        }

        if (!action) {
            const incomingSeq = state.actionSeq ?? 0;
            const localSeq = this.syncClient.getSnapshot().localSeq;
            // Checkpoint snapshot after incremental gameActions — skip duplicate replay queue
            if (prev !== null && incomingSeq > 0 && incomingSeq === localSeq) {
                if (this.gameStore.hasPendingUpdates()) {
                    this.gameStore.enqueueSnapshotCheckpoint(state);
                } else {
                    const stored = get(this.gameStore.gameState) as GameStateData | null;
                    const needsTurnTransition =
                        state.currentPlayerSlot === this.playerSlotIndex &&
                        stored?.currentPlayerSlot !== this.playerSlotIndex;
                    if (needsTurnTransition) {
                        this.gameStore.applySnapshotCheckpoint(state);
                    } else {
                        this.gameStore.applyLocalUpdate(state);
                    }
                }
                this.updateTooltips();
                return;
            }
            this.gameStore.handleGameStateUpdate(state);
            this.updateTooltips();
        }
    }

    /**
     * Initialize the game - call this from onMount
     */
    async initialize(mapContainer: HTMLElement | undefined): Promise<void> {
        this.setupBattleAnimations(mapContainer);
        const initialGameState = await this.initializeGameStore();
        await this.initializeServices();
        this.setupBattleStateListener();
        this.setupVisibilityRefetch();
        this.startInitialTurn(initialGameState);
    }

    /**
     * Set up battle animation system with the map container
     */
    private setupBattleAnimations(mapContainer: HTMLElement | undefined): void {
        if (mapContainer) {
            this.battleCoordinator.setMapContainer(mapContainer);
            const battleAnimationSystem = this.battleCoordinator.getBattleAnimationSystem();
            this.gameStore.setBattleAnimationSystem(battleAnimationSystem);
        }
    }

    /**
     * Initialize game store with callbacks
     */
    private async initializeGameStore(): Promise<GameStateData | null> {
        const { gameState: initialGameState } = await this.gameStore.initializeGame(
            (source: number, target: number, count: number) =>
                this.battleCoordinator.handleMoveComplete(source, target, count, () => this.updateTooltips()),
            (newState: any) => this.moveUICoordinator.handleMoveStateChange(newState, () => this.updateTooltips())
        );

        if (initialGameState) {
            this.syncClient.reset(initialGameState);
        }

        this.gameStore.setIsBattleInProgressCallback(() => this.battleCoordinator.isBattleInProgress());
        this.gameStore.setTriggerAiProcessingCallback(() => this.triggerAiProcessing());

        return initialGameState;
    }

    /**
     * Initialize WebSocket and audio services
     */
    private async initializeServices(): Promise<void> {
        await this.websocket.initialize();
        await audioSystem.enable();
    }

    /**
     * Set up battle state update listener for animations
     */
    private setupBattleStateListener(): void {
        if (typeof window === 'undefined') return;

        this.boundBattleStateHandler = ((event: CustomEvent) => {
            const committed = get(this.gameStore.gameState) as GameStateData | null;
            this.gameStore.gameState.set(withCommittedTurnStats(event.detail.gameState, committed));
        }) as EventListener;

        window.addEventListener('battleStateUpdate', this.boundBattleStateHandler);
    }

    /**
     * Start the initial turn (timer, tooltips, AI processing)
     */
    private startInitialTurn(initialGameState: GameStateData | null): void {
        if (!initialGameState) return;

        this.turnTimerCoordinator.handleTurnChange(initialGameState);
        this.lastTurnNumber = initialGameState.turnNumber || 0;
        this.updateTooltips();

        // Trigger AI processing if current player is AI
        const currentPlayer = initialGameState.players?.find(
            (p: any) => p.slotIndex === initialGameState.currentPlayerSlot
        );
        if (currentPlayer?.isAI) {
            this.triggerAiProcessing();
        }
    }

    /**
     * Trigger AI turn processing on the server
     */
    private async triggerAiProcessing(): Promise<void> {
        try {
            await this.apiClient.triggerAiProcessing();
        } catch (error) {
            logger.error('Error triggering AI processing:', error);
        }
    }

    /**
     * Set the map container for battle animations (can be called after initialization)
     */
    setMapContainer(container: HTMLElement): void {
        this.battleCoordinator.setMapContainer(container);
        const battleAnimationSystem = this.battleCoordinator.getBattleAnimationSystem();
        this.gameStore.setBattleAnimationSystem(battleAnimationSystem);
    }

    /**
     * Get the battle animation system (for setting callbacks)
     */
    getBattleAnimationSystem() {
        return this.battleCoordinator.getBattleAnimationSystem();
    }

    /**
     * Cleanup - call this from onDestroy
     */
    destroy(): void {
        this.turnTimerCoordinator.stopTimer();
        this.battleCoordinator.destroy();
        this.connectionUnsubscribe?.();
        this.connectionUnsubscribe = null;
        this.websocket.cleanup();
        this.gameStore.destroy();
        this.gameStore.resetTurnManager();

        // Clean up battle progress subscription
        if (this.battleProgressUnsubscribe) {
            this.battleProgressUnsubscribe();
            this.battleProgressUnsubscribe = null;
        }
        this.pendingEndTurn = false;

        if (this.visibilityHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.visibilityHandler);
            this.visibilityHandler = null;
        }

        if (this.boundBattleStateHandler && typeof window !== 'undefined') {
            window.removeEventListener('battleStateUpdate', this.boundBattleStateHandler);
        }
    }

    /**
     * Check for game end
     */
    checkGameEnd(gameState: GameStateData | null, players: Player[]): void {
        this.gameEndCoordinator.checkGameEnd(gameState, players);
    }

    // Move UI delegation methods
    handleRegionClick(region: any, isMyTurn: boolean): void {
        this.moveUICoordinator.handleRegionClick(region, isMyTurn);
    }

    handleTempleClick(regionIndex: number, isMyTurn: boolean): void {
        this.moveUICoordinator.handleTempleClick(regionIndex, isMyTurn);
    }

    handleSoldierCountChange(count: number): void {
        this.moveUICoordinator.handleSoldierCountChange(count);
    }

    confirmSoldierSelection(count: number): void {
        this.moveUICoordinator.confirmSoldierSelection(count);
    }

    cancelSoldierSelection(): void {
        this.moveUICoordinator.cancelSoldierSelection();
    }

    closeTempleUpgradePanel(): void {
        this.moveUICoordinator.closeTempleUpgradePanel();
    }

    /**
     * Purchase temple upgrade (execute locally and queue for server)
     */
    async purchaseUpgrade(regionIndex: number, upgradeIndex: number): Promise<void> {
        const gameState = get(this.gameStore.gameState) as GameStateData | null;
        if (!gameState) {
            alert('Game state not ready. Please try again.');
            return;
        }

        try {
            this.undoManager.saveState(gameState, this.playerSlotIndex);

            const gameStateObj = new GameState(gameState);
            const player = gameStateObj.getPlayerBySlotIndex(this.playerSlotIndex);
            if (!player) {
                throw new Error(`Player not found: ${this.playerSlotIndex}`);
            }

            const command = new BuildCommand(gameStateObj, player, regionIndex, upgradeIndex);
            const processor = new CommandProcessor();
            const result = processor.process(command);

            if (!result.success) {
                throw new Error(result.error || 'Build command failed');
            }

            const newGameStateData = result.newState!.toJSON();
            this.gameStore.applyLocalUpdate(newGameStateData);

            this.moveQueue.push({
                type: 'BUILD',
                regionIndex,
                upgradeIndex
            });

            this.undoManager.disableUndo();
        } catch (error) {
            logger.error('Purchase upgrade error:', error);
            alert('Error purchasing upgrade: ' + (error instanceof Error ? error.message : 'Unknown error'));
        }
    }

    /**
     * End turn - send all queued moves to server
     * If a battle is in progress, defer until it completes
     */
    async endTurn(): Promise<void> {
        if (get(this.endTurnInProgressStore)) {
            return;
        }
        if (this.battleCoordinator.isBattleInProgress()) {
            this.pendingEndTurn = true;
            this.subscribeToWaitForBattleCompletion();
            return;
        }

        await this.executeEndTurn();
    }

    /**
     * Subscribe to battle progress store and execute end turn when battle completes
     */
    private subscribeToWaitForBattleCompletion(): void {
        // Clean up any existing subscription
        if (this.battleProgressUnsubscribe) {
            this.battleProgressUnsubscribe();
        }

        const battleInProgressStore = this.battleCoordinator.getBattleInProgressStore();
        this.battleProgressUnsubscribe = battleInProgressStore.subscribe(inProgress => {
            if (!inProgress && this.pendingEndTurn) {
                this.pendingEndTurn = false;

                // Clean up subscription
                if (this.battleProgressUnsubscribe) {
                    this.battleProgressUnsubscribe();
                    this.battleProgressUnsubscribe = null;
                }

                // Execute the deferred end turn
                this.executeEndTurn();
            }
        });
    }

    /**
     * Execute the actual end turn logic.
     * We rely on WebSocket for the resulting game state. If no update arrives
     * within the timeout, we fail fast with a clear error.
     */
    private async executeEndTurn(): Promise<void> {
        if (!this.websocket.isConnected()) {
            alert('WebSocket reconnecting. Please wait a moment for the connection to restore, then try again.');
            return;
        }

        this.turnTimerCoordinator.stopTimer();
        this.endTurnInProgressStore.set(true);
        this.endTurnInProgressFlag = true;

        try {
            const queuedMoves = this.moveQueue.getAll();
            const turnNumberBefore = (get(this.gameStore.gameState) as GameStateData | null)?.turnNumber ?? -1;

            this.gameStore.setEndTurnInProgress(true);
            await this.gameStore.whenQueueDrained();
            const stateBeforeAis = get(this.gameStore.gameState) as GameStateData | null;

            const response = await this.apiClient.endTurn(this.playerId, queuedMoves);
            this.moveQueue.clear();
            // Clear both the UI store and MoveSystem so the next turn does not inherit
            // a stale SELECT_TARGET selection (which makes the first click a silent cancel).
            this.gameStore.getMoveSystem()?.processAction({ type: CANCEL });
            this.moveUICoordinator.resetMoveState();

            if (response?.gameState) {
                const finalState = response.gameState as GameStateData;
                this.syncClient.reset(finalState, finalState.actionSeq);
                this.gameStore.pushEndTurnResponseAndProcess(
                    response.gameState,
                    stateBeforeAis,
                    response.gameStateAfterHuman ?? null,
                    response.aiReplayMoves
                );
                // State is in the queue and will be applied when replay finishes; no need to wait
                // for WebSocket, so we avoid timeouts during long AI battle replays.
            } else {
                this.gameStore.setEndTurnInProgress(false);
                await this.waitForPostEndTurnUpdate(turnNumberBefore);
            }
        } catch (error) {
            logger.error('End turn error:', error);
            alert('Failed to end turn: ' + (error instanceof Error ? error.message : 'Unknown error'));
        } finally {
            this.gameStore.setEndTurnInProgress(false);
            this.endTurnInProgressStore.set(false);
            this.endTurnInProgressFlag = false;
        }
    }

    /**
     * Wait for a WebSocket game state update after end turn. Fail fast with a
     * clear error if none arrives (so WebSocket issues are visible, not hidden).
     */
    private waitForPostEndTurnUpdate(turnNumberBefore: number): Promise<void> {
        const TIMEOUT_MS = 15000;

        const alreadyUpdated = (state: GameStateData | null): boolean =>
            !!state && (state.turnNumber > turnNumberBefore || state.currentPlayerSlot !== this.playerSlotIndex);

        const current = get(this.gameStore.gameState) as GameStateData | null;
        if (alreadyUpdated(current)) return Promise.resolve();

        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                unsubscribe();
                const connected = this.websocket.isConnected();
                reject(
                    new Error(
                        connected
                            ? 'Game state did not update after end turn. WebSocket may not be receiving server updates.'
                            : 'WebSocket disconnected. Reconnect or refresh the page to continue.'
                    )
                );
            }, TIMEOUT_MS);

            const unsubscribe = this.gameStore.gameState.subscribe((state: GameStateData | null) => {
                if (!alreadyUpdated(state)) return;
                clearTimeout(timeoutId);
                unsubscribe();
                resolve();
            });
        });
    }

    /**
     * Undo the last move (client-side only until turn ends)
     */
    async undo(): Promise<void> {
        const gameState = get(this.gameStore.gameState) as GameStateData | null;

        if (!this.undoManager.canUndo(gameState, this.playerSlotIndex)) {
            return;
        }

        const previousState = this.undoManager.undo();
        if (!previousState) return;

        this.moveQueue.pop();
        this.moveUICoordinator.resetMoveState(previousState.movesRemaining || 3);
        this.modalManager.hideSoldierSelection();
        this.gameStore.handleGameStateUpdate(previousState);

        const moveSystem = this.gameStore.getMoveSystem();
        if (moveSystem) {
            moveSystem.reset();
        }

        this.updateTooltips();
    }

    /**
     * Check if undo is currently available
     */
    canUndo(): boolean {
        const gameState = get(this.gameStore.gameState) as GameStateData | null;
        return this.undoManager.canUndo(gameState, this.playerSlotIndex);
    }

    showInstructions(): void {
        this.modalManager.showInstructions();
    }

    closeInstructions(): void {
        this.modalManager.closeInstructions();
    }

    /**
     * Resign from the game. Call after user has confirmed in the UI (e.g. confirmation modal).
     */
    async resign(): Promise<void> {
        // Stop the timer immediately - resigned player becomes a spectator
        this.turnTimerCoordinator.stopTimer();

        try {
            await this.apiClient.resign(this.playerId);
            // Don't redirect - stay on the page to spectate or see game summary
            // The WebSocket update will trigger checkGameEnd() which will show
            // the game summary modal if the game has ended
        } catch (error) {
            logger.error('Resign error:', error);
            alert('Failed to resign from game: ' + (error instanceof Error ? error.message : 'Unknown error'));
        }
    }

    /**
     * Update tutorial tooltips based on current game state
     */
    private updateTooltips(): void {
        const gameState = get(this.gameStore.gameState) as GameStateData | null;
        const regions = get(this.gameStore.regions) as any[];
        const currentMoveState = get(this.moveUICoordinator.getMoveStateStore());
        this.tutorialCoordinator.updateTooltips(gameState, regions, currentMoveState as any);
    }

    /**
     * Dismiss a tutorial tooltip
     */
    dismissTooltip(tooltipId: string): void {
        this.tutorialCoordinator.dismissTooltip(tooltipId);
        this.updateTooltips();
    }

    /**
     * Get stores for component binding
     */
    /**
     * Manually reconnect WebSocket (e.g. after tab switch when auto-reconnect did not run)
     */
    async reconnect(): Promise<void> {
        await this.websocket.reconnect();
    }

    getStores() {
        return {
            modalState: this.modalManager.getModalState(),
            moveState: this.moveUICoordinator.getMoveStateStore(),
            isConnected: this.websocket.getConnectedStore(),
            tutorialTips: this.tutorialCoordinator.getTutorialTipsStore(),
            battleInProgress: this.battleCoordinator.getBattleInProgressStore(),
            endTurnInProgress: this.endTurnInProgressStore
        };
    }
}
