// Manages turn transitions, banners, and highlighting
import { writable, derived, get } from 'svelte/store';
import type { Readable } from 'svelte/store';
import type { Player, GameStateData } from '#lib/game/entities/gameTypes.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { logger } from 'multiplayer-framework/shared';

const BANNER_AUTO_COMPLETE_BUFFER_MS = 100;
const TRANSITION_AUTO_COMPLETE_BUFFER_MS = 200;
const TRANSITION_SETTLE_MS = 100;

export interface TurnState {
    currentPlayerIndex: number;
    previousPlayerIndex: number | null;
    showBanner: boolean;
    bannerComplete: boolean;
    turnStartTime: number;
    isTransitioning: boolean;
}

/**
 * Interface for turn/banner management. Injected into GameStateUpdater and
 * createGameStateStore so tests can use a mock and the dependency is explicit.
 */
export interface ITurnManager {
    initialize(gameState: GameStateData, players: Player[]): void;
    showInitialTurnBanner(localPlayerSlotIndex: number): Promise<void>;
    onBannerComplete(): void;
    onReplayBannerComplete(): void;
    updateGameState(gameState: GameStateData): void;
    updatePlayerSlotTracking(newPlayerSlotIndex: number): void;
    ensureBannerWillShowFor(slotIndex: number): void;
    enableHighlighting(): void;
    hideBanner(): void;
    showReplayBannerForPlayer(playerSlotIndex: number): Promise<void>;
    setReplayingPlayerSlot(slot: number | null): void;
    clearReplayBannerTracking(): void;
    reset(): void;
    transitionToPlayer(newPlayerSlotIndex: number, gameState: GameStateData): Promise<void>;
    readonly state: Readable<TurnState>;
    readonly currentPlayer: Readable<Player | null>;
    readonly shouldShowBanner: Readable<boolean>;
    readonly shouldHighlightRegions: Readable<boolean>;
    readonly gameData: Readable<GameStateData | null>;
    readonly shouldShowReplayBanner: Readable<boolean>;
    readonly replayPlayer: Readable<Player | null>;
    readonly replayingPlayerSlot: Readable<number | null>;
}

export class TurnManager implements ITurnManager {
    private turnState = writable<TurnState>({
        currentPlayerIndex: 0,
        previousPlayerIndex: null,
        showBanner: false,
        bannerComplete: true,
        turnStartTime: Date.now(),
        isTransitioning: false
    });

    private gameState = writable<GameStateData | null>(null);
    private players = writable<Player[]>([]);
    private previousSlotIndex: number | null = null;

    // Replay banner state - used to show banners before replaying other players' moves
    private replayBannerPlayer = writable<Player | null>(null);
    private replayingPlayerSlotStore = writable<number | null>(null);
    private lastReplayBannerSlot: number | null = null;
    private onReplayBannerCompleteCallback: (() => void) | null = null;

    // Track active timers for cleanup
    private activeTimers: ReturnType<typeof setTimeout>[] = [];

    // Public stores for components to subscribe to
    public readonly state = { subscribe: this.turnState.subscribe };
    public readonly gameData = { subscribe: this.gameState.subscribe };
    public readonly playerList = { subscribe: this.players.subscribe };

    // Derived stores for convenience
    public readonly currentPlayer = derived(
        [this.turnState, this.players],
        ([state, players]) => players[state.currentPlayerIndex] || null
    );

    public readonly previousPlayer = derived([this.turnState, this.players], ([state, players]) =>
        state.previousPlayerIndex !== null ? players[state.previousPlayerIndex] : null
    );

    public readonly shouldShowBanner = derived(this.turnState, state => state.showBanner && !state.bannerComplete);

    public readonly shouldHighlightRegions = derived(
        [this.turnState, this.gameState],
        ([state, gameState]) => state.bannerComplete && !state.isTransitioning && !gameState?.endResult
    );

    // Show banners before replaying other players' moves
    public readonly shouldShowReplayBanner = derived(this.replayBannerPlayer, player => player !== null);

    public readonly replayPlayer = {
        subscribe: this.replayBannerPlayer.subscribe
    };

    /** Slot index of the player whose moves are currently being replayed (for roster highlight) */
    public readonly replayingPlayerSlot = {
        subscribe: this.replayingPlayerSlotStore.subscribe
    };

    /**
     * Initialize the turn manager with game data
     */
    public initialize(gameState: GameStateData, players: Player[]): void {
        this.gameState.set(gameState);
        this.players.set(players);

        const arrayIndex = this.findArrayIndexForSlot(gameState.currentPlayerSlot, players);

        // Set previousSlotIndex to track first player
        this.previousSlotIndex = gameState.currentPlayerSlot;

        // For the initial game state, show highlights immediately without banner
        // Banners are only for turn transitions, not the initial state
        this.turnState.update(state => ({
            ...state,
            currentPlayerIndex: arrayIndex,
            previousPlayerIndex: null,
            showBanner: false,
            bannerComplete: true,
            turnStartTime: Date.now()
        }));
    }

    /**
     * Show the initial "your turn" banner when loading into a game where it's already
     * the local player's turn. This is separate from turn transitions.
     */
    public async showInitialTurnBanner(localPlayerSlotIndex: number): Promise<void> {
        if (!this.shouldShowInitialBanner(localPlayerSlotIndex)) {
            return;
        }

        return new Promise(resolve => {
            this.activateBannerState();
            this.onBannerCompleteCallback = () => resolve();
            this.setupBannerAutoComplete();
        });
    }

    private shouldShowInitialBanner(localPlayerSlotIndex: number): boolean {
        const gameState = get(this.gameState);
        if (!gameState) return false;
        if (gameState.currentPlayerSlot !== localPlayerSlotIndex) return false;

        const players = get(this.players);
        return players.some(p => p.slotIndex === localPlayerSlotIndex);
    }

    private activateBannerState(): void {
        this.turnState.update(state => ({
            ...state,
            showBanner: true,
            bannerComplete: false,
            isTransitioning: true
        }));
    }

    private setupBannerAutoComplete(): void {
        this.scheduleTimer(() => {
            const state = get(this.turnState);
            if (state.showBanner && !state.bannerComplete) {
                this.onBannerComplete();
            }
        }, GAME_CONSTANTS.BANNER_TIME + BANNER_AUTO_COMPLETE_BUFFER_MS);
    }

    /**
     * Handle a turn transition to a new player
     */
    public async transitionToPlayer(newPlayerSlotIndex: number, gameState: GameStateData): Promise<void> {
        this.updateStoresWithNewGameState(gameState);

        const newArrayIndex = this.findArrayIndexForSlot(newPlayerSlotIndex);
        const isNewTurn = this.previousSlotIndex !== newPlayerSlotIndex;

        this.logTurnTransition(newPlayerSlotIndex, isNewTurn);
        this.applyTurnStateUpdate(newArrayIndex, isNewTurn);

        this.previousSlotIndex = newPlayerSlotIndex;

        await this.waitForDerivedStoreUpdate();
        this.setupBannerAutoCompleteIfNeeded(isNewTurn);

        await new Promise<void>(r => setTimeout(r, TRANSITION_SETTLE_MS));
    }

    private updateStoresWithNewGameState(gameState: GameStateData): void {
        this.gameState.set(gameState);
        if (gameState.players) {
            this.players.set(gameState.players);
        }
    }

    private logTurnTransition(newPlayerSlotIndex: number, isNewTurn: boolean): void {
        if (isNewTurn) {
            const players = get(this.players);
            const newPlayer = players.find(p => p.slotIndex === newPlayerSlotIndex);
            logger.debug('Turn transition:', {
                previousSlot: this.previousSlotIndex,
                newSlot: newPlayerSlotIndex,
                newPlayerName: newPlayer?.name
            });
        }
    }

    private applyTurnStateUpdate(newArrayIndex: number, isNewTurn: boolean): void {
        this.turnState.update(state => ({
            ...state,
            previousPlayerIndex: isNewTurn ? state.currentPlayerIndex : state.previousPlayerIndex,
            currentPlayerIndex: newArrayIndex,
            isTransitioning: true,
            showBanner: isNewTurn,
            bannerComplete: !isNewTurn,
            turnStartTime: isNewTurn ? Date.now() : state.turnStartTime
        }));
    }

    private waitForDerivedStoreUpdate(): Promise<void> {
        return new Promise(r => setTimeout(r, 0));
    }

    private setupBannerAutoCompleteIfNeeded(isNewTurn: boolean): void {
        if (isNewTurn) {
            this.scheduleTimer(() => {
                const state = get(this.turnState);
                if (state.isTransitioning || !state.bannerComplete) {
                    this.onBannerComplete();
                }
            }, GAME_CONSTANTS.BANNER_TIME + TRANSITION_AUTO_COMPLETE_BUFFER_MS);
        }
    }

    private findArrayIndexForSlot(slotIndex: number, playerList?: Player[]): number {
        const players = playerList ?? get(this.players);
        const index = players.findIndex(p => p.slotIndex === slotIndex);
        return index >= 0 ? index : 0;
    }

    private onBannerCompleteCallback: (() => void) | null = null;

    /**
     * Called when the turn banner animation completes
     */
    public onBannerComplete(): void {
        this.hideBanner();
        this.completeTurnTransition();

        if (this.onBannerCompleteCallback) {
            this.onBannerCompleteCallback();
            this.onBannerCompleteCallback = null;
        }
    }

    /**
     * Complete the turn transition and enable region highlighting
     */
    private completeTurnTransition(): void {
        this.turnState.update(state => ({
            ...state,
            isTransitioning: false
        }));
    }

    /**
     * Update game state without triggering turn transition
     */
    public updateGameState(gameState: GameStateData): void {
        this.gameState.set(gameState);
    }

    /**
     * Update the current player slot tracking without showing a banner.
     * Call this when the turn changes to another player (not the local player)
     * so that the next transitionToPlayer call will correctly detect a new turn.
     */
    public updatePlayerSlotTracking(newPlayerSlotIndex: number): void {
        this.previousSlotIndex = newPlayerSlotIndex;
    }

    /**
     * Ensure the next transitionToPlayer(slotIndex) will show the banner.
     * Call before transitionToPlayer when we know the turn changed but the manager
     * may still think the previous slot was this one (e.g. after reconnect or replay-after-end-turn).
     */
    public ensureBannerWillShowFor(slotIndex: number): void {
        if (this.previousSlotIndex === slotIndex) {
            this.previousSlotIndex = -1;
        }
    }

    /**
     * Force enable region highlighting by ensuring transition is complete.
     * Call this after banner animations to make sure regions are highlighted.
     */
    public enableHighlighting(): void {
        this.turnState.update(state => ({
            ...state,
            isTransitioning: false,
            bannerComplete: true,
            showBanner: false
        }));
    }

    /**
     * Get regions owned by the current player
     */
    public getCurrentPlayerRegions(): number[] {
        const gameState = get(this.gameState);
        const players = get(this.players);
        const { currentPlayerIndex } = get(this.turnState);

        if (!gameState || !gameState.ownersByRegion) return [];

        const currentPlayer = players[currentPlayerIndex];
        if (!currentPlayer) return [];

        const ownersByRegion = gameState.ownersByRegion;
        const playerSlotIndex = currentPlayer.slotIndex;

        return Object.keys(ownersByRegion)
            .map(k => parseInt(k))
            .filter(regionIndex => ownersByRegion[regionIndex] === playerSlotIndex);
    }

    /**
     * Get regions owned by the current player that have at least one soldier
     */
    public getMovableRegions(): number[] {
        const ownedRegions = this.getCurrentPlayerRegions();
        const gameState = get(this.gameState);

        if (!gameState) return [];

        return ownedRegions.filter(regionIndex => {
            const soldiers = gameState.soldiersByRegion[regionIndex] || [];
            return soldiers.length > 0;
        });
    }

    /**
     * Check if a region is owned by the current player
     */
    public isCurrentPlayerRegion(regionIndex: number): boolean {
        const gameState = get(this.gameState);
        const players = get(this.players);
        const { currentPlayerIndex } = get(this.turnState);

        if (!gameState || !gameState.ownersByRegion) return false;

        const currentPlayer = players[currentPlayerIndex];
        if (!currentPlayer) return false;

        return gameState.ownersByRegion[regionIndex] === currentPlayer.slotIndex;
    }

    /**
     * Force show the turn banner (useful for manual triggering)
     */
    public showBanner(): void {
        this.turnState.update(state => ({
            ...state,
            showBanner: true,
            bannerComplete: false
        }));
    }

    /**
     * Force hide the turn banner
     */
    public hideBanner(): void {
        this.turnState.update(state => ({
            ...state,
            showBanner: false,
            bannerComplete: true
        }));
    }

    /**
     * Get current turn statistics
     */
    public getTurnStats(): {
        currentPlayerIndex: number;
        turnDuration: number;
        ownedRegions: number;
        movableRegions: number;
    } {
        const state = get(this.turnState);

        const ownedRegions = this.getCurrentPlayerRegions();
        const movableRegions = this.getMovableRegions();

        return {
            currentPlayerIndex: state?.currentPlayerIndex ?? 0,
            turnDuration: Date.now() - (state?.turnStartTime ?? Date.now()),
            ownedRegions: ownedRegions.length,
            movableRegions: movableRegions.length
        };
    }

    /**
     * Reset the turn manager
     */
    public reset(): void {
        this.clearAllTimers();

        this.turnState.set({
            currentPlayerIndex: 0,
            previousPlayerIndex: null,
            showBanner: false,
            bannerComplete: true,
            turnStartTime: Date.now(),
            isTransitioning: false
        });

        this.gameState.set(null);
        this.players.set([]);
        this.onBannerCompleteCallback = null;
        this.previousSlotIndex = null;
        this.clearReplayBannerTracking();
    }

    /**
     * Show a replay banner for a specific player before replaying their moves.
     * Only shows the banner if this player is different from the last replay banner shown.
     * Returns a promise that resolves when the banner animation completes.
     */
    public async showReplayBannerForPlayer(playerSlotIndex: number): Promise<void> {
        if (this.lastReplayBannerSlot === playerSlotIndex) {
            return;
        }

        const player = this.findPlayerBySlot(playerSlotIndex);
        if (!player) {
            return;
        }

        this.lastReplayBannerSlot = playerSlotIndex;

        return new Promise(resolve => {
            this.replayBannerPlayer.set(player);
            this.onReplayBannerCompleteCallback = resolve;
            this.setupReplayBannerAutoComplete(player);
        });
    }

    private findPlayerBySlot(playerSlotIndex: number): Player | undefined {
        const players = get(this.players);
        return players.find(p => p.slotIndex === playerSlotIndex);
    }

    private setupReplayBannerAutoComplete(player: Player): void {
        this.scheduleTimer(() => {
            if (get(this.replayBannerPlayer) === player) {
                this.onReplayBannerComplete();
            }
        }, GAME_CONSTANTS.BANNER_TIME + BANNER_AUTO_COMPLETE_BUFFER_MS);
    }

    /**
     * Called when the replay banner animation completes
     */
    public onReplayBannerComplete(): void {
        const player = get(this.replayBannerPlayer);
        if (player !== null) {
            this.replayingPlayerSlotStore.set(player.slotIndex);
        }
        this.replayBannerPlayer.set(null);

        if (this.onReplayBannerCompleteCallback) {
            this.onReplayBannerCompleteCallback();
            this.onReplayBannerCompleteCallback = null;
        }
    }

    /**
     * Clear the slot used for roster highlight during replay. Call when a player's replay finishes.
     */
    public setReplayingPlayerSlot(slot: number | null): void {
        this.replayingPlayerSlotStore.set(slot);
    }

    /**
     * Clear replay banner tracking - call when local player's turn starts
     * so the next round of replay banners will show correctly
     */
    public clearReplayBannerTracking(): void {
        this.lastReplayBannerSlot = null;
        this.replayBannerPlayer.set(null);
        this.replayingPlayerSlotStore.set(null);
        this.onReplayBannerCompleteCallback = null;
    }

    private scheduleTimer(callback: () => void, ms: number): void {
        const id = setTimeout(() => {
            this.activeTimers = this.activeTimers.filter(t => t !== id);
            callback();
        }, ms);
        this.activeTimers.push(id);
    }

    private clearAllTimers(): void {
        for (const id of this.activeTimers) {
            clearTimeout(id);
        }
        this.activeTimers = [];
    }
}

// Singleton instance (legacy; createGameStateStore now creates its own TurnManager per game)
export const turnManager = new TurnManager();
