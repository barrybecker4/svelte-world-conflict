<script lang="ts">
    import { onMount, onDestroy, createEventDispatcher } from 'svelte';
    import { goto } from '$app/navigation';
    import { logger } from 'multiplayer-framework/shared';
    import { CopyToClipboardButton } from 'shared-ui';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import type { PendingGameConfiguration, PlayerSlot } from '$lib/game/types';

    const dispatch = createEventDispatcher();

    interface Props {
        gameId: string;
        initialGame?: {
            status: string;
            players: any[];
            pendingConfiguration?: PendingGameConfiguration;
        } | null;
    }

    let { gameId, initialGame = null }: Props = $props();

    let game = $state<{
        status: string;
        players: any[];
        pendingConfiguration?: PendingGameConfiguration;
    } | null>(null);

    // Update game when initialGame prop changes
    $effect(() => {
        game = initialGame;
    });
    let loading = $state(false);
    let error: string | null = $state(null);
    let isConnected = $state(false);
    let currentPlayerId: number | null = $state(null);
    let isCreator = $state(false);
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    let wsClient: GameWebSocketClient | null = null;

    onMount(async () => {
        const currentGameId = gameId;
        const creatorInfo = loadGameCreator(currentGameId);
        if (creatorInfo) {
            currentPlayerId = creatorInfo.playerSlotIndex ?? null;
            isCreator = creatorInfo.isCreator === true;
        }

        // Connect to WebSocket
        try {
            const creatorInfoForWs = loadGameCreator(currentGameId);
            const playerId = creatorInfoForWs?.playerId;
            wsClient = new GameWebSocketClient(playerId);

            // Listen for game started
            wsClient.onGameStarted(() => {
                console.log('[WaitingRoom] Received gameStarted WebSocket notification');
                dispatch('gameStarted', { gameId: currentGameId });
                // Trigger a refresh to update the game status
                refreshGame();
            });

            // Listen for player joined
            wsClient.onPlayerJoined(async (data: any) => {
                console.log('[WaitingRoom] Received playerJoined WebSocket message:', data);
                await refreshGame();
            });

            // Listen for player left
            wsClient.on('playerLeft', async (data: any) => {
                console.log('[WaitingRoom] Received playerLeft WebSocket message:', data);
                await refreshGame();
            });

            await wsClient.connect(currentGameId);
            isConnected = true;
        } catch (err) {
            logger.error('Failed to connect WebSocket:', err);
        }

        // Poll for updates
        pollInterval = setInterval(refreshGame, 2000);
        await refreshGame();
    });

    onDestroy(() => {
        if (pollInterval) {
            clearInterval(pollInterval);
        }
        wsClient?.disconnect();
    });

    async function refreshGame() {
        const currentGameId = gameId;
        try {
            const response = await fetch(`/api/game/${currentGameId}`);
            if (!response.ok) {
                throw new Error('Failed to load game');
            }
            const data = await response.json() as {
                status: string;
                players: any[];
                pendingConfiguration?: PendingGameConfiguration;
            };

            console.log('[WaitingRoom] Refreshed game data:', {
                status: data.status,
                players: data.players,
                playerSlots: data.pendingConfiguration?.playerSlots?.length
            });

            if (data.status === 'ACTIVE') {
                console.log('[WaitingRoom] Game status is ACTIVE, dispatching gameStarted event');
                dispatch('gameStarted', { gameId: currentGameId });
                // Don't call goto() here - let the parent page component handle the navigation
                // by reacting to the gameStarted event and reloading game data
            } else {
                game = data;
            }
        } catch (err) {
            logger.warn('Failed to refresh game:', err);
        }
    }

    async function handleStartGame() {
        const currentGameId = gameId;
        loading = true;
        error = null;
        try {
            console.log('[WaitingRoom] Starting game:', { gameId: currentGameId, gameStatus: game?.status });
            const response = await fetch(`/api/game/${currentGameId}/start`, {
                method: 'POST'
            });

            if (!response.ok) {
                const errorData = await response.json() as { error?: string };
                console.error('[WaitingRoom] Start game failed:', errorData);
                throw new Error(errorData.error || 'Failed to start game');
            }

            const result = await response.json() as { status?: string; success?: boolean; gameId?: string };
            console.log('[WaitingRoom] Start game successful:', result);

            // If game was already started, refresh to get the new status
            if (result.status === 'ACTIVE') {
                await refreshGame();
            }

            dispatch('gameStarted', { gameId: currentGameId });
            goto(`/game/${currentGameId}`);
        } catch (err) {
            console.error('[WaitingRoom] Start game error:', err);
            error = err instanceof Error ? err.message : 'Failed to start game';
        } finally {
            loading = false;
        }
    }

    async function handleLeaveGame() {
        const creatorInfo = loadGameCreator(gameId);
        const playerId = creatorInfo?.playerId;

        if (!playerId) {
            // Not actually in the game, just navigate away
            dispatch('gameLeft');
            goto('/');
            return;
        }

        try {
            const response = await fetch(`/api/game/${gameId}/leave`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            });

            if (!response.ok) {
                const errorData = await response.json() as { error?: string };
                logger.warn('Failed to leave game:', errorData.error || 'Unknown error');
            } else {
                const { removeGameCreator } = await import('$lib/client/stores/clientStorage');
                removeGameCreator(gameId);
            }
        } catch (err) {
            logger.error('Failed to leave game:', err);
            // Still navigate away even if API call fails
        } finally {
            dispatch('gameLeft');
            goto('/');
        }
    }

    const playerSlots = $derived(game?.pendingConfiguration?.playerSlots || []);

    // Helper to get player name for a slot
    const getPlayerNameForSlot = (slotIndex: number): string | null => {
        const player = game?.players?.find((p: any) => p.slotIndex === slotIndex);
        return player?.name || null;
    };

    // Count actually open slots (Open slots that don't have a player yet)
    const openSlots = $derived(
        playerSlots.filter((s: PlayerSlot) => {
            if (s.type !== 'Open') return false;
            // Check if this open slot has been filled by a player
            return !game?.players?.some((p: any) => p.slotIndex === s.slotIndex);
        }).length
    );

    // Count filled slots (Set + AI + Open slots that have players)
    const filledSlots = $derived(
        playerSlots.filter((s: PlayerSlot) => {
            if (s.type === 'Set' || s.type === 'AI') return true;
            if (s.type === 'Open') {
                // Open slot is filled if a player exists for it
                return game?.players?.some((p: any) => p.slotIndex === s.slotIndex);
            }
            return false;
        }).length
    );

    const seatedPlayerCount = $derived(filledSlots);
    const canStartGame = $derived(seatedPlayerCount >= 2);

    // Debug logging
    $effect(() => {
        if (game) {
            console.log('[WaitingRoom] Game state updated:', {
                players: game.players,
                playerSlots: playerSlots.length,
                openSlots,
                filledSlots,
                seatedPlayerCount
            });
        }
    });
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room">
        <header>
            <h1>🌌 Waiting Room</h1>
            <div class="game-info">
                <span class="game-id">
                    Game: <strong>{gameId}</strong>
                    <CopyToClipboardButton
                        size="sm"
                        variant="default"
                        title="Copy game ID"
                        copiedTitle="Copied!"
                        ariaLabel="Copy game ID"
                        text={gameId}
                    />
                </span>
                <span class="connection-status" class:connected={isConnected}>
                    {isConnected ? '🟢 Connected' : '🔴 Disconnected'}
                </span>
            </div>
        </header>

        {#if error}
            <div class="error">{error}</div>
        {/if}

        <div class="content">
            {#if game}
                <section class="players-section">
                    <h2>Players ({seatedPlayerCount}/{playerSlots.length})</h2>
                    <div class="player-grid">
                        {#each playerSlots as slot (slot.slotIndex)}
                            {@const hasPlayer = !!getPlayerNameForSlot(slot.slotIndex)}
                            {@const playerName = getPlayerNameForSlot(slot.slotIndex)}
                            <div
                                class="player-slot"
                                class:filled={slot.type === 'Set' || slot.type === 'AI' || (slot.type === 'Open' && hasPlayer)}
                                class:open={slot.type === 'Open' && !hasPlayer}
                                class:current={slot.slotIndex === currentPlayerId}
                            >
                                <div class="slot-info">
                                    <span class="slot-name">
                                        <span class="slot-icon">
                                            {#if slot.type === 'Set'}
                                                👤
                                            {:else if slot.type === 'AI'}
                                                🤖
                                            {:else if slot.type === 'Open' && playerName}
                                                👤
                                            {:else}
                                                🔓
                                            {/if}
                                        </span>
                                        {#if slot.type === 'Set'}
                                            {slot.name || playerName || `Player ${slot.slotIndex + 1}`}
                                        {:else if slot.type === 'AI'}
                                            {slot.name || `AI ${slot.slotIndex + 1}`}
                                        {:else if slot.type === 'Open'}
                                            {#if playerName}
                                                {playerName}
                                            {:else}
                                                <span class="open-text">&lt;Open&gt;</span>
                                            {/if}
                                        {/if}
                                    </span>
                                </div>

                                {#if slot.slotIndex === currentPlayerId}
                                    <span class="you-badge">YOU</span>
                                {/if}
                            </div>
                        {/each}
                    </div>
                </section>

                <div class="status-message">
                    {#if openSlots > 0}
                        <p>⏳ Waiting for {openSlots} more player{openSlots !== 1 ? 's' : ''}...</p>
                        <p class="share-hint">
                            Share game ID:
                            <span class="share-id">
                                <strong>{gameId}</strong>
                                <CopyToClipboardButton
                                    size="sm"
                                    variant="default"
                                    title="Copy game ID"
                                    copiedTitle="Copied!"
                                    ariaLabel="Copy game ID"
                                    text={gameId}
                                />
                            </span>
                        </p>
                    {:else}
                        <p class="ready">🚀 All players ready!</p>
                    {/if}
                </div>
            {/if}
        </div>

        <footer>
            {#if isCreator && openSlots > 0}
                <button
                    class="start-btn"
                    onclick={handleStartGame}
                    disabled={loading || !canStartGame}
                >
                    {loading ? 'Starting...' : 'Start Anyway'}
                </button>
            {/if}
            <button class="leave-btn" onclick={handleLeaveGame}>
                Leave Game
            </button>
        </footer>
    </div>
</div>

<style>
    .waiting-room-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        padding: 1rem;
    }

    .waiting-room {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        width: 100%;
        max-width: 700px;
        max-height: 90vh;
        overflow-y: auto;
        color: #e5e7eb;
    }

    header {
        padding: 1.5rem;
        border-bottom: 1px solid #374151;
        text-align: center;
    }

    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: #a78bfa;
    }

    .game-info {
        display: flex;
        justify-content: center;
        gap: 1.5rem;
        margin-top: 0.5rem;
        font-size: 0.9rem;
        color: #9ca3af;
        flex-wrap: wrap;
    }

    .game-id {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
    }

    .game-id strong {
        color: #a78bfa;
        font-family: monospace;
    }

    .connection-status {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .connection-status.connected {
        color: #22c55e;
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

    .content {
        padding: 1.5rem;
    }

    .players-section {
        margin-bottom: 1.5rem;
    }

    h2 {
        margin: 0 0 1rem;
        font-size: 1rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .player-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 0.75rem;
    }

    .player-slot {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        transition: all 0.2s;
    }

    .player-slot.filled {
        border-color: #4c1d95;
    }

    .player-slot.current {
        border-color: #a855f7;
        background: rgba(168, 85, 247, 0.1);
    }

    .player-slot.open {
        border-style: dashed;
    }

    .slot-info {
        flex: 1;
        min-width: 0;
    }

    .slot-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .slot-icon {
        font-size: 1rem;
        flex-shrink: 0;
    }

    .open-text {
        color: #9ca3af;
    }

    .you-badge {
        position: absolute;
        top: -8px;
        right: 8px;
        background: #a855f7;
        color: white;
        padding: 0.125rem 0.5rem;
        border-radius: 4px;
        font-size: 0.7rem;
        font-weight: bold;
    }

    .status-message {
        text-align: center;
        padding: 1rem;
        background: rgba(168, 85, 247, 0.1);
        border-radius: 8px;
    }

    .status-message p {
        margin: 0.25rem 0;
    }

    .status-message .ready {
        color: #22c55e;
        font-weight: bold;
    }

    .share-hint {
        font-size: 0.9rem;
        color: #9ca3af;
    }

    .share-hint strong {
        color: #a78bfa;
        font-family: monospace;
    }

    .share-id {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        margin-left: 0.35rem;
    }

    footer {
        display: flex;
        justify-content: center;
        gap: 1rem;
        padding: 1.5rem;
        border-top: 1px solid #374151;
    }

    .start-btn {
        padding: 0.75rem 2rem;
        background: linear-gradient(135deg, #22c55e, #16a34a);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        cursor: pointer;
    }

    .start-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #16a34a, #15803d);
    }

    .start-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .leave-btn {
        padding: 0.75rem 2rem;
        background: #374151;
        border: none;
        border-radius: 8px;
        color: #e5e7eb;
        cursor: pointer;
    }

    .leave-btn:hover {
        background: #4b5563;
    }

    @media (max-width: 640px) {
        .player-grid {
            grid-template-columns: 1fr;
        }
    }
</style>
