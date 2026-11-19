<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import type { GalacticGameStateData, Player } from '#lib/game/entities/gameTypes.js';
    import { isGameCompleted, isPlayerEliminated } from '#lib/client/utils/gameStateChecks.js';
    import { AudioButton, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { battleAnimations } from '#lib/client/stores/battleAnimationStore.js';
    import { isConnected as isConnectedStore } from '#lib/client/stores/gameStateStore.js';
    import { VERSION } from '#lib/version.js';
    import PlayerStatsDisplay from './info-panel/PlayerStatsDisplay.svelte';
    import Leaderboard from './info-panel/Leaderboard.svelte';
    import GameResultModal from './modals/GameResultModal.svelte';
    import DefeatedModal from './modals/DefeatedModal.svelte';

    interface Props {
        gameState: GalacticGameStateData;
        currentPlayerId?: number | null;
        isConnected?: boolean; // Keep for backward compatibility, but use store directly
        onNewGame?: (() => void) | null;
        onResign?: (() => void) | null;
        onLeave?: (() => void) | null;
        onShowInstructions?: (() => void) | null;
        hasResigned?: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        hasRematch?: boolean;
        onRematch?: (() => void) | null;
        onJoinRematch?: (() => void) | null;
    }

    let {
        gameState,
        currentPlayerId = null,
        isConnected: isConnectedProp = false, // Keep prop but don't use it
        onNewGame = null,
        onResign = null,
        onLeave = null,
        onShowInstructions = null,
        hasResigned = false,
        rematchBusy = false,
        rematchError = null,
        hasRematch = false,
        onRematch = null,
        onJoinRematch = null
    }: Props = $props();

    // Use the store directly for reactive connection status
    // This ensures the UI updates when the connection status changes
    const isConnected = $derived($isConnectedStore);

    // Check if current player is eliminated (resigned or defeated)
    const isEliminated = $derived(isPlayerEliminated(gameState, currentPlayerId));

    // Time tracking with interval for live updates
    let currentTime = $state(Date.now());
    let timerInterval: ReturnType<typeof setInterval>;

    onMount(() => {
        timerInterval = setInterval(() => {
            currentTime = Date.now();
        }, 1000);
    });

    onDestroy(() => {
        if (timerInterval) {
            clearInterval(timerInterval);
        }
    });

    const currentPlayer = $derived(gameState.players.find(p => p.slotIndex === currentPlayerId));
    const myPlanets = $derived(gameState.planets.filter(p => p.ownerId === currentPlayerId));
    const myShipsOnPlanets = $derived(myPlanets.reduce((sum, p) => sum + p.ships, 0));
    const myArmadaShips = $derived(
        gameState.armadas.filter(a => a.ownerId === currentPlayerId).reduce((sum, a) => sum + a.ships, 0)
    );
    const totalShips = $derived(myShipsOnPlanets + myArmadaShips);
    const totalResources = $derived(
        currentPlayerId !== null ? (gameState.resourcesByPlayer?.[currentPlayerId] ?? 0) : 0
    );

    const timeRemaining = $derived(
        Math.max(0, gameState.startTime + gameState.durationMinutes * 60 * 1000 - currentTime)
    );
    const minutesRemaining = $derived(Math.floor(timeRemaining / 60000));
    const secondsRemaining = $derived(Math.floor((timeRemaining % 60000) / 1000));

    function getPlayerStats(player: Player) {
        const planets = gameState.planets.filter(p => p.ownerId === player.slotIndex);
        const ships =
            planets.reduce((sum, p) => sum + p.ships, 0) +
            gameState.armadas.filter(a => a.ownerId === player.slotIndex).reduce((sum, a) => sum + a.ships, 0);
        return { planets: planets.length, ships };
    }

    // Sort players by planets owned (descending)
    const sortedPlayers = $derived(
        [...gameState.players].sort((a, b) => {
            const aStats = getPlayerStats(a);
            const bStats = getPlayerStats(b);
            if (aStats.planets !== bStats.planets) return bStats.planets - aStats.planets;
            return bStats.ships - aStats.ships;
        })
    );

    // Delay showing game over until all battle animations complete
    const shouldShowGameOver = $derived(isGameCompleted(gameState) && $battleAnimations.size === 0);

    // Delay showing eliminated/resigned message until battle animations complete
    const shouldShowEliminatedMessage = $derived((isEliminated || hasResigned) && $battleAnimations.size === 0);

    // Only show players as eliminated in leaderboard if they're not currently being attacked
    // This prevents showing elimination before the battle animation finishes
    const playersBeingAttacked = $derived(
        new Set(Array.from($battleAnimations.values()).map(anim => anim.replay.defenderPlayerId))
    );
    const visibleEliminatedPlayers = $derived(
        (gameState.eliminatedPlayers ?? []).filter(playerId => !playersBeingAttacked.has(playerId))
    );

    // Feedback dialog state
    let showFeedbackDialog = $state(false);

    // Game result dialog: show when game over, user can close it; New Game stays in nav
    let resultDialogDismissed = $state(false);
    $effect(() => {
        if (!shouldShowGameOver) {
            resultDialogDismissed = false;
        }
    });
    const showGameResultDialog = $derived(shouldShowGameOver && !resultDialogDismissed);

    // Defeated dialog: latch when eliminated (not resigned) and animations done; stay open until user dismisses
    let defeatedDialogDismissed = $state(false);
    let defeatedDialogLatched = $state(false);
    $effect(() => {
        if (isEliminated && !hasResigned && shouldShowEliminatedMessage) {
            defeatedDialogLatched = true;
        }
        if (!isEliminated) {
            defeatedDialogLatched = false;
            defeatedDialogDismissed = false;
        }
    });
    const showDefeatedDialog = $derived(defeatedDialogLatched && !defeatedDialogDismissed);
</script>

<div class="panel">
    <!-- Game timer -->
    <div class="timer-section">
        <span class="timer-label">TIME REMAINING</span>
        <span class="timer" data-testid="time-remaining">
            {minutesRemaining}:{secondsRemaining.toString().padStart(2, '0')}
        </span>
    </div>

    <!-- Current player stats -->
    {#if currentPlayer}
        <PlayerStatsDisplay
            myPlanets={myPlanets.length}
            {totalShips}
            {totalResources}
            armadaCount={gameState.armadas.filter(a => a.ownerId === currentPlayerId).length}
        />
    {/if}

    <!-- Leaderboard -->
    <Leaderboard
        sortedPlayers={sortedPlayers.map(p => ({ ...p, ...getPlayerStats(p) }))}
        {currentPlayerId}
        eliminatedPlayers={visibleEliminatedPlayers}
    />

    <!-- Game result: movable dialog (GameResultModal) + New Game in nav when game over -->
    {#if shouldShowGameOver}
        <div class="game-over-actions">
            {#if onNewGame}
                <button class="new-game-btn" onclick={onNewGame} data-testid="new-game-btn"> New Game </button>
            {/if}
        </div>
    {/if}

    <!-- Resigned/eliminated: notice and Leave button -->
    {#if !shouldShowGameOver && (hasResigned || isEliminated)}
        <div class="action-section">
            <div class="resigned-notice">
                {#if shouldShowEliminatedMessage}
                    {#if hasResigned}
                        <p>You have resigned. You can continue watching.</p>
                    {:else if isEliminated}
                        <p>You have been defeated. You can continue watching.</p>
                    {/if}
                {/if}
                {#if onLeave}
                    <button class="leave-btn" onclick={onLeave}> Leave </button>
                {/if}
            </div>
        </div>
    {/if}

    <!-- Icon buttons row (Resign icon consistent with world-conflict) -->
    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if onResign && gameState.status !== 'COMPLETED' && !hasResigned && !isEliminated}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <!-- Connection status at bottom (low priority) -->
    <div
        class="connection-status connection-status-bottom"
        class:connected={isConnected}
        data-testid="connection-status"
    >
        <span class="status-dot"></span>
        {isConnected ? 'Connected' : 'Disconnected'}
    </div>
</div>

<GameResultModal
    isOpen={showGameResultDialog}
    {gameState}
    {currentPlayerId}
    {rematchBusy}
    {rematchError}
    {hasRematch}
    onRematch={onRematch ?? undefined}
    onJoinRematch={onJoinRematch ?? undefined}
    onclose={() => (resultDialogDismissed = true)}
/>

<DefeatedModal isOpen={showDefeatedDialog} onclose={() => (defeatedDialogDismissed = true)} />

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Galactic Conflict™"
    gameVersion={VERSION}
    playerName={currentPlayer?.name}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .panel {
        padding: 1rem;
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        min-height: 100%;
    }

    .connection-status {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.8rem;
        color: #ef4444;
        margin-bottom: 1rem;
    }

    .connection-status.connected {
        color: #22c55e;
    }

    .connection-status-bottom {
        margin-bottom: 0;
        margin-top: 0.75rem;
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
        font-size: 0.75rem;
    }

    .status-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: currentColor;
    }

    .timer-section {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }

    .timer-label {
        font-size: 0.75rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .timer {
        font-size: 0.95rem;
        font-weight: bold;
        color: #a78bfa;
        font-family: monospace;
    }

    /* Action section - no margin-top: auto so roster and Resign stay close on small screens */
    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
    }

    .resigned-notice {
        text-align: center;
    }

    .resigned-notice p {
        color: #9ca3af;
        font-size: 0.85rem;
        margin: 0 0 0.75rem 0;
    }

    .leave-btn {
        width: 100%;
        padding: 0.75rem 1.5rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        font-size: 0.9rem;
        cursor: pointer;
        transition: all 0.2s;
    }

    .leave-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
        transform: scale(1.02);
    }

    .game-over-actions {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
    }

    .new-game-btn {
        width: 100%;
        padding: 0.75rem 1.5rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        font-size: 0.9rem;
        cursor: pointer;
        transition: all 0.2s;
    }

    .new-game-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
        transform: scale(1.02);
    }

    /* Icon buttons - reduced gap above so Resign and icons stay close to roster on small screens */
    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: 0.75rem;
    }
</style>
