<script lang="ts">
    import { Button } from 'shared-ui';
    import { createEventDispatcher } from 'svelte';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';
    import { logger } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { useWaitingRoomWebSocket } from '$lib/composables/useWaitingRoomWebSocket';
    import { useSlotInfo } from '$lib/composables/useSlotInfo';

    const dispatch = createEventDispatcher();

    let { gameId, initialGame = null }: { gameId: string; initialGame?: PendingGameData | null } = $props();

    let game = $state<PendingGameData | null>(null);

    $effect(() => {
        // Only sync the initial snapshot into local state when `initialGame` changes.
        // Do NOT also read `game` in this effect, otherwise it will re-run on every `game` update
        // (e.g. polling/WebSocket) and overwrite the latest state with the stale snapshot.
        game = initialGame;
    });

    // Use slot info composable
    const slotInfo = useSlotInfo(gameId, { value: game });
    const allSlots = $derived(slotInfo.getAllSlots());
    const seatedPlayerCount = $derived(slotInfo.countSeatedPlayers());
    const isCreator = $derived(slotInfo.checkIfCreator());
    const canStartGame = $derived(seatedPlayerCount >= 2);

    // Setup WebSocket
    useWaitingRoomWebSocket(gameId, { value: game }, {
        onGameStarted: (gameId) => {
            dispatch('gameStarted', { gameId });
        },
        onGameUpdate: async (gameData) => {
            if (typeof window !== 'undefined') {
                try {
                    const apiClient = new GameApiClient(gameId);
                    const currentGame = await apiClient.getGameState();
                    game = currentGame;
                } catch (error) {
                    logger.warn('[WaitingRoom] Error updating game state:', error);
                }
            }
        }
    });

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

    function handleLeaveGame() {
        dispatch('gameLeft');
    }
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container">
        <header>
            <h1>🌌 Waiting Room</h1>
            <div class="game-info">
                <span class="game-id">Game: {gameId}</span>
            </div>
        </header>

        {#if game}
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

            <div class="status-section">
                {#if allSlots.some(s => s.type === 'open')}
                    <p>Waiting for players to join...</p>
                {:else}
                    <p>All slots filled. Ready to start!</p>
                {/if}
            </div>
        {/if}

        <footer>
            {#if isCreator}
                <Button variant="primary" onclick={handleStartGame} disabled={!canStartGame}>Start Anyway</Button>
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

    footer {
        margin-top: 2rem;
        display: flex;
        gap: 1rem;
        justify-content: center;
    }
</style>
