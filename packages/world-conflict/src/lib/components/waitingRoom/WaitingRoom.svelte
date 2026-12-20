<script lang="ts">
    import {
        Button,
        LoadingState,
        AdBanner,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        GameInfoHeader,
        NameInput,
        countOpenSlots,
        countActivePlayers,
        countTotalActiveSlots,
        useWaitingRoomSync
    } from 'shared-ui';
    import { onMount, createEventDispatcher } from 'svelte';
    import GameSettingsDisplay from './GameSettingsDisplay.svelte';
    import { WaitingRoomManager } from './WaitingRoomManager';
    import { useAdContainerCleanup } from './useAdContainerCleanup';
    import { getPlayerConfig } from '#lib/game/constants/playerConfigs.js';
    import { loadGameCreator, loadPlayerName, savePlayerName, saveGameCreator, removeGameCreator } from '#lib/client/stores/clientStorage.js';
    import { validateStoredCreator, validatePlayerName } from '#lib/client/stores/waitingRoomValidation.js';
    import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { logger } from 'multiplayer-framework/shared';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';

    const dispatch = createEventDispatcher();

    interface Props {
        gameId: string;
        initialGame?: PendingGameData | null;
    }

    let { gameId, initialGame = null }: Props = $props();

    // Use $derived to create a reactive reference that can be safely used in closures
    const currentGameId = $derived(gameId);

    let manager: WaitingRoomManager = $state(null as unknown as WaitingRoomManager);
    // Use $state for reactive variables that need to trigger $derived updates
    let game = $state<PendingGameData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let currentPlayerId = $state<number | null>(null);
    let isCreator = $state(false);
    let playerName = $state('');
    let selectedSlot = $state<number | null>(null);
    const openSeats = $derived(
        (game?.pendingConfiguration?.playerSlots ?? []).filter(
            slot => slot.type === 'Open' && !game?.players.some(p => p.slotIndex === slot.slotIndex)
        )
    );
    const seatTaken = $derived(selectedSlot !== null && !openSeats.some(s => s.slotIndex === selectedSlot));
    let joinLoading = $state(false);
    let joinError = $state<string | null>(null);
    let hasStarted = false;

    function triggerGameStartedOnce() {
        if (hasStarted) return;
        if (currentPlayerId === null) {
            if (!joinLoading) joinError = 'This game has already started.';
            return;
        }
        hasStarted = true;
        dispatch('gameStarted', { gameId: currentGameId });
    }

    async function fetchState() {
        const started = await manager.loadGameState({ showLoading: false });
        if (started) triggerGameStartedOnce();
    }

    onMount(() => {
        const gameCreator = loadGameCreator(currentGameId);
        if (gameCreator) {
            currentPlayerId = gameCreator.playerSlotIndex;
        }

        const storedName = loadPlayerName();
        if (storedName) {
            playerName = storedName;
        }

        function checkIfCreator() {
            const creator = loadGameCreator(currentGameId);
            if (game && creator?.isCreator && currentPlayerId !== null) {
                isCreator = currentPlayerId === creator.playerSlotIndex;
            } else {
                isCreator = false;
            }
        }

        function checkStoredCreatorValidity() {
            const creator = loadGameCreator(currentGameId);
            const validation = validateStoredCreator(game, creator);
            
            if (!validation.isValid && validation.shouldClearCreatorInfo) {
                // Stale or invalid creator info - clear it
                removeGameCreator(currentGameId);
                currentPlayerId = null;
                manager.setCurrentPlayerId(null);
                isCreator = false;
                if (validation.errorMessage) {
                    joinError = validation.errorMessage;
                }
            }
        }

        manager = new WaitingRoomManager(currentGameId, currentPlayerId);
        manager.setInitialGame(initialGame);
        // Always load fresh state once on entry (initialGame can be stale by the time the
        // player lands in the waiting room, especially when another player joins).
        void fetchState();

        const unsubGame = manager.game.subscribe(value => {
            game = value;
            if (value?.status !== 'PENDING') return;
            checkStoredCreatorValidity();
            checkIfCreator();
            selectedSlot ??= openSeats[0]?.slotIndex ?? null;
        });
        const unsubLoading = manager.loading.subscribe(value => (loading = value));
        const unsubError = manager.error.subscribe(value => (error = value));

        return () => {
            unsubGame();
            unsubLoading();
            unsubError();
        };
    });

    useWaitingRoomSync({
        gameId: () => currentGameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (currentPlayerId !== null ? String(currentPlayerId) : undefined),
        enabled: () => true,
        pollMode: () => 'waiting',
        fetchState,
        onGameStarted: () => triggerGameStartedOnce(),
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

    async function handleNameSubmit({ name }: { name: string }) {
        if (joinLoading || currentPlayerId !== null) return;
        const slotIndex = selectedSlot;
        if (slotIndex === null || seatTaken) {
            joinError = openSeats.length ? 'That seat is taken. Choose another seat.' : 'This game has no open seats.';
            return;
        }
        const validation = validatePlayerName(game, name, currentPlayerId);
        if (!validation.isValid) {
            joinError = validation.errorMessage ?? 'Name is already taken.';
            return;
        }
        joinError = null;
        joinLoading = true;

        try {
            savePlayerName(name);
            const apiClient = new GameApiClient(currentGameId);
            const result = await apiClient.joinGame(name, slotIndex);

            if (result.player?.slotIndex !== slotIndex) {
                joinError = 'Failed to join game';
                return;
            }

            saveGameCreator(currentGameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name,
                isCreator: false
            });

            currentPlayerId = slotIndex;
            manager.setCurrentPlayerId(slotIndex);
            await fetchState();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to join game';
            joinError = message;
            logger.error('[WaitingRoom] Error joining game:', err);
        } finally {
            joinLoading = false;
        }
    }

    function handleStartGame() {
        manager.startGame(() => {
            dispatch('gameStarted', { gameId: currentGameId });
        });
    }

    function handleLeaveGame() {
        if (currentPlayerId === null) {
            dispatch('gameLeft');
            return;
        }
        manager.leaveGame(() => {
            dispatch('gameLeft');
        });
    }

    // Derived values using Svelte 5 runes
    const openSlotsCount = $derived(game ? countOpenSlots(game) : 0);
    const activePlayersCount = $derived(game ? countActivePlayers(game) : 0);
    const totalActiveSlots = $derived(game ? countTotalActiveSlots(game) : GAME_CONSTANTS.MAX_PLAYERS);

    // Ad configuration
    const adUnitId = $derived(import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '');
    const showAds = $derived(adUnitId && !loading && game);

    $effect(() => useAdContainerCleanup());
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <LoadingState {loading} loadingText="Loading game...">
            {#if error}
                <div class="error-message">
                    ⚠️ {error}
                </div>
            {/if}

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
                                    <option value={slot.slotIndex}>{getPlayerConfig(slot.slotIndex).defaultName}</option>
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
            {/if}

            {#if game}
                <GameInfoHeader
                    gameId={currentGameId}
                    playerCount={activePlayersCount}
                    maxPlayers={totalActiveSlots}
                    isConnected={wsConnected}
                />
            {/if}

            {#if game}
                <div class="players-section">
                    <h2>Players</h2>
                    <div class="player-slots">
                        {#each Array(4) as _, slotIndex}
                            {@const slotInfo = manager.getSlotInfo(game, slotIndex, getPlayerConfig)}
                            <PlayerSlotCard {slotIndex} {slotInfo} />
                        {/each}
                    </div>
                </div>

                <GameSettingsDisplay {game} />

                <WaitingRoomStatusMessage {openSlotsCount} gameId={currentGameId} />

                <div class="action-buttons">
                    {#if isCreator && openSlotsCount > 0}
                        <Button
                            variant="success"
                            size="lg"
                            onclick={handleStartGame}
                            disabled={loading}
                            data-testid="start-game-btn"
                        >
                            Start Anyway
                        </Button>
                    {/if}
                    <Button
                        variant="danger"
                        size="lg"
                        onclick={handleLeaveGame}
                        disabled={loading || joinLoading}
                        data-testid="leave-game-btn"
                    >
                        {currentPlayerId === null ? 'Back to lobby' : 'Leave Game'}
                    </Button>
                </div>
            {/if}
        </LoadingState>

        {#if showAds}
            <div class="ad-container">
                <AdBanner {adUnitId} adFormat="rectangle" className="waiting-room-ad" />
            </div>
        {/if}
    </div>
</div>

<style>
    .waiting-room-overlay {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(135deg, rgba(0, 0, 0, 0.9), rgba(15, 23, 42, 0.95));
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        backdrop-filter: blur(5px);
    }

    .waiting-room-container {
        background: linear-gradient(145deg, #1e293b, #334155);
        border: 2px solid #475569;
        border-radius: 16px;
        padding: 1.5rem;
        padding-bottom: 1rem;
        width: 90%;
        max-width: 600px;
        max-height: 90vh;
        overflow-y: auto;
        color: white;
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
    }

    .error-message {
        background: rgba(239, 68, 68, 0.2);
        border: 1px solid #ef4444;
        border-radius: 8px;
        padding: 0.75rem;
        margin-bottom: 0.75rem;
        text-align: center;
        color: #fecaca;
    }

    .players-section {
        margin-bottom: 1.25rem;
    }

    .players-section h2 {
        margin: 0 0 0.75rem 0;
        font-size: 1.3rem;
        color: #f1f5f9;
    }

    .player-slots {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: 0.5rem;
    }

    .action-buttons {
        display: flex;
        justify-content: center;
        gap: 1rem;
        flex-wrap: wrap;
        margin-top: 0.5rem;
        margin-bottom: 0;
    }

    .join-container {
        margin-bottom: 1rem;
        padding: 0.75rem;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.35);
    }

    @media (max-width: 640px) {
        .waiting-room-container {
            width: 95%;
            padding: 1.25rem;
        }

        .player-slots {
            grid-template-columns: 1fr;
        }

        .action-buttons {
            flex-direction: column;
            align-items: center;
        }

        .action-buttons :global(button) {
            width: 100%;
            max-width: 200px;
        }
    }

    .ad-container {
        display: flex;
        justify-content: center;
        margin-top: 1rem;
    }

    /* Hide ad container when it's empty (ad failed to load) */
    .ad-container:empty {
        display: none;
        margin: 0;
        padding: 0;
        border: none;
    }

    /* Hide empty AdSense iframes that may be created */
    .ad-container :global(div[id^='aswift_'][id$='_host']) {
        min-height: 0 !important;
    }

    .ad-container :global(div[id^='aswift_'][id$='_host']:empty),
    .ad-container :global(div[id^='aswift_'][id$='_host']:not(:has(iframe))) {
        display: none !important;
        height: 0 !important;
        width: 0 !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
    }
</style>
