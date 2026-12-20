<script lang="ts">
    import { Button, NameInput, InviteLinkButton, PlayWindowBanner, useWaitingRoomSync } from 'shared-ui';
    import { createEventDispatcher, onMount } from 'svelte';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { getPlayerToken, TOKEN_NAMES } from '#lib/game/constants/playerConfigs.js';
    import { logger } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { useSlotInfo } from '#lib/composables/useSlotInfo.js';
    import { loadGameCreator, loadPlayerName, savePlayerName, saveGameCreator } from '#lib/client/stores/clientStorage.js';
    import { stashOpeningPresentation } from '#lib/client/stores/pendingOpeningPresentation.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { playWindows } from '#lib/config/playWindows.js';

    const dispatch = createEventDispatcher();

    let { gameId, initialGame = null }: { gameId: string; initialGame?: PendingGameData | null } = $props();

    let game = $state<PendingGameData | null>(null);
    let currentPlayerId = $state<number | null>(null);
    let playerName = $state('');
    let selectedSlot = $state<number | null>(null);
    let joinLoading = $state(false);
    let joinError = $state<string | null>(null);
    let isConnected = $state(false);
    let hasStarted = false;
    /** True while start/join HTTP is in flight — blocks premature gameStarted before presentation is stashed. */
    let deferGameStarted = false;

    function triggerGameStartedOnce() {
        if (hasStarted || deferGameStarted) return;
        if (currentPlayerId === null) {
            joinError = 'This game has already started.';
            return;
        }
        hasStarted = true;
        dispatch('gameStarted', { gameId });
    }

    async function refreshGameState() {
        try {
            const apiClient = new GameApiClient(gameId);
            const currentGame = await apiClient.getGameState();
            if (currentGame?.status === 'ACTIVE') {
                if (currentGame?.gameState) {
                    triggerGameStartedOnce();
                }
                return;
            }
            game = currentGame;
            selectedSlot ??= openSeats[0]?.slotIndex ?? null;
        } catch (error) {
            logger.warn('[WaitingRoom] Error refreshing game state:', error);
        }
    }

    onMount(async () => {
        game = initialGame;
        const creatorInfo = loadGameCreator(gameId);
        if (
            creatorInfo &&
            game?.players.some(
                player => player.slotIndex === creatorInfo.playerSlotIndex && player.name === creatorInfo.playerName
            )
        ) {
            currentPlayerId = creatorInfo.playerSlotIndex;
        }

        playerName = loadPlayerName() ?? '';
        selectedSlot = openSeats[0]?.slotIndex ?? null;
        await refreshGameState();
    });

    const allSlots = $derived.by(() => useSlotInfo(gameId, { value: game }).getAllSlots());
    const openSeats = $derived(allSlots.filter(slot => slot.type === 'open'));
    const seatTaken = $derived(selectedSlot !== null && !openSeats.some(s => s.slotIndex === selectedSlot));
    const seatedPlayerCount = $derived.by(() => useSlotInfo(gameId, { value: game }).countSeatedPlayers());
    const isCreator = $derived(currentPlayerId !== null && useSlotInfo(gameId, { value: game }).checkIfCreator());
    const canStartGame = $derived(seatedPlayerCount >= 2);
    const openSlotsCount = $derived(openSeats.length);
    const hasOpenSlots = $derived(openSlotsCount > 0);

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (currentPlayerId !== null ? String(currentPlayerId) : undefined),
        enabled: () => true,
        pollMode: () => 'waiting',
        fetchState: refreshGameState,
        onGameStarted: () => triggerGameStartedOnce(),
        onConnectionChange: connected => {
            isConnected = connected;
        }
    });

    async function handleNameSubmit({ name }: { name: string }) {
        if (joinLoading || currentPlayerId !== null) return;
        const slotIndex = selectedSlot;
        if (slotIndex === null || seatTaken) {
            joinError = openSeats.length ? 'That seat is taken. Choose another seat.' : 'This game has no open seats.';
            return;
        }
        joinError = null;
        joinLoading = true;
        deferGameStarted = true;

        try {
            savePlayerName(name);
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.joinGame(name, slotIndex);
            if (result.player?.slotIndex !== slotIndex) {
                joinError = 'Failed to join game';
                return;
            }

            saveGameCreator(gameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            currentPlayerId = slotIndex;
            stashOpeningPresentation(gameId, result.presentation);

            const currentGame = await apiClient.getGameState();
            game = currentGame;

            if (currentGame && currentGame.status === 'ACTIVE') {
                deferGameStarted = false;
                triggerGameStartedOnce();
                return;
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to join game';
            joinError = message;
        } finally {
            deferGameStarted = false;
            joinLoading = false;
        }
    }

    async function handleStartGame() {
        if (!canStartGame || deferGameStarted) return;

        deferGameStarted = true;
        try {
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.startGame({ startAnyway: true });
            // Must stash before leaving waiting room: gameStarted WS / ACTIVE poll can
            // otherwise mount the board and consume opening presentation as null.
            stashOpeningPresentation(gameId, result.presentation);
            deferGameStarted = false;
            triggerGameStartedOnce();
        } catch (error) {
            logger.error('[WaitingRoom] Error starting game:', error);
            deferGameStarted = false;
        }
    }

    async function handleLeaveGame() {
        if (currentPlayerId === null) {
            dispatch('gameLeft');
            return;
        }

        try {
            const apiClient = new GameApiClient(gameId);
            await apiClient.leaveGame(currentPlayerId.toString());
            const { removeGameCreator } = await import('#lib/client/stores/clientStorage.js');
            removeGameCreator(gameId);
            dispatch('gameLeft');
        } catch (err) {
            logger.error('Failed to leave game:', err);
            dispatch('gameLeft');
        }
    }
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <header>
            <h1>🌌 Waiting Room</h1>
        </header>

        {#if currentPlayerId === null}
            <div class="join-container">
                {#if openSeats.length > 1 || seatTaken}
                    <label>
                        Choose seat
                        <select bind:value={selectedSlot} disabled={joinLoading} class="min-h-11 rounded bg-gray-800 px-3">
                            {#if seatTaken}
                                <option value={selectedSlot} disabled>Seat taken</option>
                            {/if}
                            {#each openSeats as slot (slot.slotIndex)}
                                <option value={slot.slotIndex}>{TOKEN_NAMES[getPlayerToken(slot.slotIndex)]}</option>
                            {/each}
                        </select>
                    </label>
                {/if}
                <NameInput
                    bind:value={playerName}
                    title="Join this game"
                    placeholder="Player name..."
                    buttonText={joinLoading ? 'Joining...' : 'Join game'}
                    loading={joinLoading}
                    error={joinError}
                    autofocus={true}
                    onsubmit={handleNameSubmit}
                />
            </div>
        {:else if joinError}
            <p class="text-red-300" role="alert">{joinError}</p>
        {/if}

        {#if game}
            <div class="players-section">
                <h2>Players</h2>
                <div class="player-list">
                    {#each allSlots as slot (slot.slotIndex)}
                        <div
                            class="player-item"
                            class:open-slot={slot.type === 'open'}
                            class:ai-slot={slot.type === 'ai'}
                            class:creator-slot={slot.type === 'creator'}
                        >
                            {#if slot.type === 'open'}
                                <span class="slot-label">🔓</span>
                            {:else if slot.type === 'ai'}
                                <span class="slot-label">🤖</span>
                            {:else if slot.type === 'creator'}
                                <span class="slot-label">👤</span>
                            {:else}
                                <span class="slot-label">✓</span>
                            {/if}
                            <span class="slot-name">{slot.name}</span>
                        </div>
                    {/each}
                </div>
            </div>

            <div class="status-message">
                {#if hasOpenSlots}
                    <p>⏳ Waiting for {openSlotsCount} more player{openSlotsCount !== 1 ? 's' : ''}...</p>
                    <p class="share-hint">
                        Invite friends (game <strong>{gameId}</strong>):
                        <span class="share-id">
                            <InviteLinkButton {gameId} shareTitle="Join my Galactopoly game" />
                        </span>
                    </p>
                {:else}
                    <p class="ready">🚀 All players ready!</p>
                {/if}
            </div>

            {#if seatedPlayerCount === 1}
                <PlayWindowBanner schedule={playWindows} variant="waiting" />
            {/if}
        {/if}

        <footer>
            {#if isCreator}
                <Button
                    variant="primary"
                    onclick={handleStartGame}
                    disabled={!canStartGame}
                    data-testid="start-game-btn">Start Anyway</Button
                >
            {/if}
            <Button variant="ghost" onclick={handleLeaveGame} disabled={joinLoading}>
                {currentPlayerId === null ? 'Back to lobby' : 'Leave Game'}
            </Button>
        </footer>
    </div>
</div>

<style>
    .waiting-room-overlay {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2rem;
    }

    .waiting-room-container {
        background: rgba(31, 41, 55, 0.9);
        border-radius: 1rem;
        padding: 2rem;
        max-width: 600px;
        width: 100%;
    }

    header h1 {
        margin: 0 0 1rem;
    }

    .player-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin: 1rem 0;
    }

    .player-item {
        padding: 0.75rem;
        background: rgba(55, 65, 81, 0.5);
        border-radius: 0.25rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .player-item.open-slot {
        background: rgba(16, 185, 129, 0.2);
        border: 1px solid rgba(16, 185, 129, 0.5);
    }

    .player-item.ai-slot {
        background: rgba(139, 92, 246, 0.2);
        border: 1px solid rgba(139, 92, 246, 0.5);
    }

    .player-item.creator-slot {
        background: rgba(59, 130, 246, 0.2);
        border: 1px solid rgba(59, 130, 246, 0.5);
    }

    .slot-label {
        font-size: 1.2rem;
    }

    .slot-name {
        flex: 1;
    }

    .join-container {
        margin-bottom: 1.25rem;
        padding: 1rem;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.35);
    }

    footer {
        margin-top: 2rem;
        display: flex;
        gap: 1rem;
        justify-content: center;
    }
</style>
