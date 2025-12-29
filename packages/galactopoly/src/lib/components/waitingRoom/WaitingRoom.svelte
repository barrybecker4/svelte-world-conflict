<script lang="ts">
    import { Button } from 'shared-ui';
    import { createEventDispatcher, onMount, onDestroy } from 'svelte';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';
    import { WebSocketClient, MessageHandler } from 'multiplayer-framework/client';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { logger } from 'multiplayer-framework/shared';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

    const dispatch = createEventDispatcher();

    let { gameId, initialGame = null }: { gameId: string; initialGame?: PendingGameData | null } = $props();

    let game = $state<PendingGameData | null>(null);
    let wsClient: WebSocketClient<GalactopolyGameStateData> | null = null;
    let messageHandler: MessageHandler<GalactopolyGameStateData> | null = null;
    let isCreator = $state(false);
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    
    $effect(() => {
        // Only sync the initial snapshot into local state when `initialGame` changes.
        // Do NOT also read `game` in this effect, otherwise it will re-run on every `game` update
        // (e.g. polling/WebSocket) and overwrite the latest state with the stale snapshot.
        game = initialGame;
    });

    $effect(() => {
        // Recompute creator status whenever relevant inputs change.
        checkIfCreator();
    });

    function checkIfCreator() {
        const currentPlayer = loadGameCreator(gameId);
        if (game && currentPlayer && currentPlayer.playerSlotIndex !== undefined) {
            // Check if the current player's slot is a "Set" type slot (creator slot)
            const slot = game.pendingConfiguration?.playerSlots?.[currentPlayer.playerSlotIndex];
            isCreator = slot?.type === 'Set';
        } else {
            isCreator = false;
        }
    }

    onMount(async () => {
        // Only setup WebSocket in browser (not during SSR)
        if (typeof window === 'undefined') return;
        
        await setupWebSocket();
        startPolling();
        
        return () => {
            // Cleanup WebSocket on unmount
            if (wsClient) {
                logger.debug('[WaitingRoom] Cleaning up WebSocket connection');
                wsClient.disconnect();
                wsClient = null;
                messageHandler = null;
            }
            // Cleanup polling
            if (pollInterval) {
                clearInterval(pollInterval);
                pollInterval = null;
            }
        };
    });

    async function checkGameStatus() {
        // Only run in browser (not during SSR)
        if (typeof window === 'undefined') return;
        
        try {
            const apiClient = new GameApiClient(gameId);
            const currentGame = await apiClient.getGameState();
            
            // If game has started, trigger the event
            if (currentGame.status === 'ACTIVE' && game?.status === 'PENDING') {
                logger.debug('[WaitingRoom] Game status changed to ACTIVE via polling');
                dispatch('gameStarted', { gameId });
            }
            
            // Update local game state
            game = currentGame;
            checkIfCreator();
        } catch (error) {
            logger.warn('[WaitingRoom] Error checking game status:', error);
        }
    }

    function startPolling() {
        // Poll every 2 seconds as a fallback if WebSocket notification is missed
        pollInterval = setInterval(() => {
            checkGameStatus();
        }, 2000);
    }

    async function setupWebSocket() {
        // Only setup WebSocket in browser (not during SSR)
        if (typeof window === 'undefined') return;
        
        try {
            const currentPlayer = loadGameCreator(gameId);
            const playerId = currentPlayer?.playerId;
            
            if (!gameId || !playerId) {
                logger.debug('[WaitingRoom] Skipping WebSocket setup - missing gameId or playerId');
                return;
            }

            logger.debug(`[WaitingRoom] Setting up WebSocket for game ${gameId}, player ${playerId}`);
            
            wsClient = new WebSocketClient<GalactopolyGameStateData>(WEBSOCKET_CONFIG);
            messageHandler = new MessageHandler<GalactopolyGameStateData>();

            // Listen for game started messages
            messageHandler.onGameStarted(() => {
                logger.debug('[WaitingRoom] Received gameStarted WebSocket message');
                dispatch('gameStarted', { gameId });
            });

            // Listen for player joined messages
            messageHandler.onPlayerJoined(async (data: any) => {
                logger.debug('[WaitingRoom] Received playerJoined WebSocket message', data);
                // Refresh game state to show updated player list
                if (typeof window !== 'undefined') {
                    await checkGameStatus();
                }
            });

            // Listen for game update messages (for pending games, this can indicate player list changes)
            messageHandler.onGameUpdate(async (data: any) => {
                logger.debug('[WaitingRoom] Received gameUpdate WebSocket message', data);
                if (typeof window !== 'undefined') {
                    // Check if game has started
                    if (data?.status === 'ACTIVE' && game?.status === 'PENDING') {
                        logger.debug('[WaitingRoom] Game transitioned to ACTIVE via gameUpdate');
                        dispatch('gameStarted', { gameId });
                    } else if (game?.status === 'PENDING') {
                        // For pending games, refresh to show updated player list
                        await checkGameStatus();
                    }
                }
            });

            wsClient.setMessageHandler(messageHandler);
            
            // Listen for connection state changes
            wsClient.onConnectionChange((connected) => {
                logger.debug(`[WaitingRoom] WebSocket connection state changed: ${connected ? 'connected' : 'disconnected'}`);
                
                // When connected, check if game has already started (in case we missed the notification)
                if (connected && game?.status === 'ACTIVE') {
                    logger.debug('[WaitingRoom] Game already ACTIVE when WebSocket connected, triggering gameStarted');
                    dispatch('gameStarted', { gameId });
                }
            });
            
            // Wait for connection to be established
            await wsClient.connect();
            logger.debug('[WaitingRoom] WebSocket connected, subscribing...');
            
            // Subscribe to the game (this will send the subscribe message when connection is ready)
            wsClient.subscribe(gameId, playerId);
            
            logger.debug('[WaitingRoom] WebSocket setup complete');
        } catch (error) {
            logger.warn('[WaitingRoom] WebSocket setup failed:', error);
        }
    }

    function getSlotInfo(slotIndex: number) {
        if (!game?.pendingConfiguration?.playerSlots) {
            // Fallback: show players if no pendingConfiguration
            const player = game?.players?.find((p: any) => p.slotIndex === slotIndex);
            return player ? { type: 'taken', name: player.name } : null;
        }

        const slot = game.pendingConfiguration.playerSlots[slotIndex];
        if (!slot) return null;

        if (slot.type === 'Set') {
            const player = game.players?.find((p: any) => p.slotIndex === slotIndex);
            return {
                type: 'creator',
                name: player?.name || slot.name || slot.defaultName || `Player ${slotIndex + 1}`
            };
        }

        if (slot.type === 'AI') {
            return {
                type: 'ai',
                name: slot.name || slot.defaultName || `AI ${slotIndex + 1}`
            };
        }

        if (slot.type === 'Open') {
            const player = game.players?.find((p: any) => p.slotIndex === slotIndex);
            if (player) {
                return {
                    type: 'taken',
                    name: player.name
                };
            }
            return {
                type: 'open',
                name: 'Open Slot'
            };
        }

        return null;
    }

    function getAllSlots() {
        if (!game?.pendingConfiguration?.playerSlots) {
            // Fallback: return players
            return game?.players?.map((p: any) => ({
                slotIndex: p.slotIndex,
                ...getSlotInfo(p.slotIndex)
            })) || [];
        }

        return game.pendingConfiguration.playerSlots
            .map((slot, index) => ({
                slotIndex: index,
                ...getSlotInfo(index)
            }))
            .filter(slot => slot.type !== null);
    }

    function countSeatedPlayers(): number {
        if (!game?.pendingConfiguration?.playerSlots) {
            // Fallback: count existing players
            return game?.players?.length || 0;
        }

        let count = 0;
        game.pendingConfiguration.playerSlots.forEach((slot: any, slotIndex: number) => {
            if (slot.type === 'Set' || slot.type === 'AI') {
                // Count Set (creator) and AI slots
                count++;
            } else if (slot.type === 'Open') {
                // Count if a player has joined this open slot
                const player = game.players?.find((p: any) => p.slotIndex === slotIndex);
                if (player) {
                    count++;
                }
            }
        });
        return count;
    }

    const seatedPlayerCount = $derived(countSeatedPlayers());
    const canStartGame = $derived(seatedPlayerCount >= 2);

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
                    {#each getAllSlots() as slot (slot.slotIndex)}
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
                {#if getAllSlots().some(s => s.type === 'open')}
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

