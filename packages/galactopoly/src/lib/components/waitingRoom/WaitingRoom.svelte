<script lang="ts">
    import { Button, NameInput, CopyToClipboardButton } from 'shared-ui';
    import { createEventDispatcher, onMount } from 'svelte';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';
    import { logger } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { useWaitingRoomWebSocket } from '$lib/composables/useWaitingRoomWebSocket';
    import { useSlotInfo } from '$lib/composables/useSlotInfo';
    import { loadGameCreator, loadPlayerName, savePlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';

    const dispatch = createEventDispatcher();

    let { gameId, initialGame = null }: { gameId: string; initialGame?: PendingGameData | null } = $props();

    // Pass a stable reactive reference object to composables
    const gameRef = $state<{ value: PendingGameData | null }>({ value: null });

    let currentPlayerId = $state<number | null>(null);
    let playerName = $state('');
    let joinLoading = $state(false);
    let joinError = $state<string | null>(null);
    let isConnected = $state(false);

    $effect(() => {
        // Only sync the initial snapshot into local state when `initialGame` changes.
        // Do NOT also read `gameRef.value` in this effect, otherwise it will re-run on every game update
        // (e.g. polling/WebSocket) and overwrite the latest state with the stale snapshot.
        gameRef.value = initialGame;
    });

    onMount(async () => {
        const currentGameId = gameId;
        const creatorInfo = loadGameCreator(currentGameId);
        if (creatorInfo) {
            currentPlayerId = creatorInfo.playerSlotIndex;
        }

        const storedName = loadPlayerName();
        if (storedName) {
            playerName = storedName;
        }

        // Load initial game state
        try {
            const apiClient = new GameApiClient(currentGameId);
            const currentGame = await apiClient.getGameState();
            gameRef.value = currentGame;

            // If we navigated here via Quick Join (no stored slot), claim an open slot.
            // Wait for game to load first so we can check for open slots
            if (currentPlayerId === null && playerName && currentGame) {
                await attemptJoin(playerName);
            }
        } catch (error) {
            logger.warn('[WaitingRoom] Error loading game state:', error);
        }
    });

    // Use slot info composable - access gameId reactively inside derived
    let slotInfo = $state<ReturnType<typeof useSlotInfo> | null>(null);
    $effect(() => {
        slotInfo = useSlotInfo(gameId, gameRef);
    });
    
    const allSlots = $derived(slotInfo?.getAllSlots() ?? []);
    const seatedPlayerCount = $derived(slotInfo?.countSeatedPlayers() ?? 0);
    const isCreator = $derived(slotInfo?.checkIfCreator() ?? false);
    const canStartGame = $derived(seatedPlayerCount >= 2);
    const openSlotsCount = $derived(slotInfo?.countOpenSlots() ?? 0);

    // Direct check for open slots as fallback
    const hasOpenSlots = $derived(
        // First check allSlots
        allSlots.some(s => s.type === 'open') ||
        // Fallback: directly check pendingConfiguration
        (gameRef.value?.pendingConfiguration?.playerSlots?.some((slot: any, index: number) => {
            if (slot.type !== 'Open') return false;
            // Check if this open slot is still available (not taken by a player)
            return !gameRef.value?.players?.some((p: any) => p.slotIndex === index);
        }) ?? false)
    );

    // Setup WebSocket - recreate when gameId changes
    let wsConnected = $state<{ value: boolean }>({ value: false });
    $effect(() => {
        const ws = useWaitingRoomWebSocket(gameId, gameRef, {
            onGameStarted: (gameIdParam) => {
                dispatch('gameStarted', { gameId: gameIdParam });
            },
            onGameUpdate: async (gameData) => {
                if (typeof window !== 'undefined') {
                    try {
                        // Use the current gameId prop value
                        const apiClient = new GameApiClient(gameId);
                        const currentGame = await apiClient.getGameState();
                        gameRef.value = currentGame;
                    } catch (error) {
                        logger.warn('[WaitingRoom] Error updating game state:', error);
                    }
                }
            }
        });
        wsConnected = ws.isConnected;
    });

    // Sync WebSocket connection status
    $effect(() => {
        isConnected = wsConnected.value;
    });

    async function attemptJoin(name: string) {
        if (joinLoading) return;
        joinError = null;
        joinLoading = true;

        try {
            const slots = gameRef.value?.pendingConfiguration?.playerSlots ?? [];
            const openSlot = slots.find((s: any) => s.type === 'Open');

            if (!openSlot) {
                joinError = 'This game has no open slots.';
                return;
            }

            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.joinGame(name, openSlot.slotIndex);
            if (!result.player) {
                joinError = 'Failed to join game';
                return;
            }

            currentPlayerId = result.player.slotIndex;
            saveGameCreator(gameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });

            // Refresh game state - if game auto-started, WebSocket will notify us
            const currentGame = await apiClient.getGameState();
            gameRef.value = currentGame;

            // Check if game started (status changed to ACTIVE)
            if (currentGame && currentGame.status === 'ACTIVE') {
                dispatch('gameStarted', { gameId });
                return;
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to join game';
            joinError = message;
        } finally {
            joinLoading = false;
        }
    }

    function handleNameSubmit(event: CustomEvent<{ name: string }>) {
        const { name } = event.detail;
        playerName = name;
        savePlayerName(name);
        attemptJoin(name);
    }

    async function handleStartGame() {
        if (!canStartGame) return;

        try {
            const apiClient = new GameApiClient(gameId);
            await apiClient.startGame();
            // The game will start and we'll receive a WebSocket notification or polling will detect it
            // The dispatch will happen automatically when game status changes
        } catch (error) {
            logger.error('[WaitingRoom] Error starting game:', error);
            // Could show an error message to the user here
        }
    }

    async function handleLeaveGame() {
        if (currentPlayerId === null) {
            // Not actually in the game, just navigate away
            dispatch('gameLeft');
            return;
        }

        try {
            const apiClient = new GameApiClient(gameId);
            await apiClient.leaveGame(currentPlayerId.toString());
            const { removeGameCreator } = await import('$lib/client/stores/clientStorage');
            removeGameCreator(gameId);
            dispatch('gameLeft');
        } catch (err) {
            logger.error('Failed to leave game:', err);
            // Still navigate away even if API call fails
            dispatch('gameLeft');
        }
    }
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <header>
            <h1>🌌 Waiting Room</h1>
        </header>

        {#if joinError}
            <div class="error">{joinError}</div>
        {/if}

        {#if currentPlayerId === null}
            <div class="join-container">
                <NameInput
                    value={playerName}
                    title="Join this game"
                    placeholder="Player name..."
                    buttonText={joinLoading ? 'Joining...' : 'Join'}
                    loading={joinLoading}
                    error={joinError}
                    autofocus={true}
                    on:submit={handleNameSubmit}
                />
            </div>
        {/if}

        {#if gameRef.value}
            <div class="players-section">
                <h2>Players</h2>
                <div class="player-list">
                    {#each allSlots as slot (slot.slotIndex)}
                        <div class="player-item" class:open-slot={slot.type === 'open'} class:ai-slot={slot.type === 'ai'} class:creator-slot={slot.type === 'creator'}>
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
                        Share game ID:
                        <span class="share-id">
                            <strong>{gameId}</strong>
                            <CopyToClipboardButton
                                size="sm"
                                variant="default"
                                aria-label="Copy game ID"
                                title="Copy game ID"
                                copiedTitle="Copied!"
                                text={gameId}
                            />
                        </span>
                    </p>
                {:else}
                    <p class="ready">🚀 All players ready!</p>
                {/if}
            </div>
        {/if}

        <footer>
            {#if isCreator}
                <Button variant="primary" onclick={handleStartGame} disabled={!canStartGame} data-testid="start-game-btn">Start Anyway</Button>
            {/if}
            <Button variant="ghost" onclick={handleLeaveGame}>Leave Game</Button>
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

    .error {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid #ef4444;
        padding: 0.75rem;
        margin: 1rem;
        border-radius: 8px;
        color: #fca5a5;
        text-align: center;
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
