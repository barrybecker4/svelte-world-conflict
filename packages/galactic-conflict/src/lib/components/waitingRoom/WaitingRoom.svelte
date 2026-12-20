<script lang="ts">
    import { onMount, createEventDispatcher } from 'svelte';
    import {
        AdBanner,
        ConnectionStatus,
        InviteLinkButton,
        NameInput,
        PlayWindowBanner,
        REMATCH_WAITING_TEXT,
        useWaitingRoomSync
    } from 'shared-ui';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import {
        loadGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName,
        clearGameCreator
    } from '#lib/client/stores/clientStorage.js';
    import { logger } from 'multiplayer-framework/shared';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { playWindows } from '#lib/config/playWindows.js';
    import PlayerSlotsList from './PlayerSlotsList.svelte';
    import GameSettingsDisplay from './GameSettingsDisplay.svelte';

    const dispatch = createEventDispatcher();

    export let gameId: string;
    export let initialGame: PendingGameData | null = null;

    let game: PendingGameData | null = initialGame;
    let loading = false;
    let error: string | null = null;
    let isConnected = false;
    let currentPlayerId: number | null = null;
    let isCreator = false;

    let playerName = '';
    let joinLoading = false;
    let joinError: string | null = null;
    let hasStarted = false;
    let refreshSeq = 0;

    function triggerGameStartedOnce() {
        if (hasStarted) return;
        if (currentPlayerId === null) {
            if (!joinLoading) joinError = 'This game has already started.';
            return;
        }
        hasStarted = true;
        dispatch('gameStarted', { gameId });
    }

    useWaitingRoomSync({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (currentPlayerId !== null ? String(currentPlayerId) : undefined),
        enabled: () => true,
        pollMode: () => 'waiting',
        fetchState: refreshGame,
        onGameStarted: () => triggerGameStartedOnce(),
        onConnectionChange: connected => {
            isConnected = connected;
        }
    });

    onMount(async () => {
        // Do not clearGameStores here or in onDestroy: when the game starts, this
        // component is destroyed while GalacticConflictGame mounts. Clearing the
        // shared store after the game has seeded it leaves the UI on "Loading game..."
        // until a WebSocket snapshot arrives — which never happens if WSS is blocked.

        const currentGameId = gameId;
        const creatorInfo = loadGameCreator(currentGameId);
        if (
            creatorInfo &&
            initialGame?.players.some(
                player => player.slotIndex === creatorInfo.playerSlotIndex && player.name === creatorInfo.playerName
            )
        ) {
            currentPlayerId = creatorInfo.playerSlotIndex;
            isCreator = creatorInfo.isCreator === true;
        }

        const storedName = loadPlayerName();
        if (storedName) {
            playerName = storedName;
        }

        // Ensure we have the latest pending configuration (slot availability)
        await refreshGame();
    });

    async function handleNameSubmit({ name }: { name: string }) {
        if (joinLoading || currentPlayerId !== null) return;
        joinError = null;
        joinLoading = true;

        try {
            const slots = game?.pendingConfiguration?.playerSlots ?? [];
            // Find an Open slot that is not already occupied by a player
            const openSlot = slots.find(s => {
                if (s.type !== 'Open') return false;
                // Check if this open slot has been filled by a player
                return !game?.players?.some((p: any) => p.slotIndex === s.slotIndex);
            });

            if (!openSlot) {
                joinError = 'This game has no open slots.';
                return;
            }

            savePlayerName(name);
            const result = await GameApiClient.joinGame(gameId, name);
            if (!result.success || !result.player) {
                joinError = result.error || 'Failed to join game';
                return;
            }

            saveGameCreator(gameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name,
                isCreator: false
            });
            currentPlayerId = result.player.slotIndex;
            isCreator = false;

            // If the server auto-started the game (last slot filled), transition immediately.
            if (result.gameStarted === true) {
                triggerGameStartedOnce();
                return;
            }

            await refreshGame();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to join game';
            joinError = message;
        } finally {
            joinLoading = false;
        }
    }

    async function refreshGame() {
        const seq = ++refreshSeq;
        const currentGameId = gameId;
        try {
            const data = await GameApiClient.getGame(currentGameId);
            if (seq !== refreshSeq) return;
            if (data.status === 'ACTIVE') {
                triggerGameStartedOnce();
            } else {
                game = data;
            }
        } catch (err) {
            if (seq !== refreshSeq) return;
            logger.warn('Failed to refresh game:', err);
        }
    }

    async function handleStartGame() {
        loading = true;
        error = null;
        try {
            await GameApiClient.startGame(gameId);
            triggerGameStartedOnce();
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to start game';
        } finally {
            loading = false;
        }
    }

    async function handleLeaveGame() {
        if (currentPlayerId === null) {
            // Not actually in the game, just navigate away
            dispatch('gameLeft');
            return;
        }

        try {
            await GameApiClient.leaveGame(gameId, currentPlayerId.toString());
            clearGameCreator(gameId);
            dispatch('gameLeft');
        } catch (err) {
            logger.error('Failed to leave game:', err);
            // Still navigate away even if API call fails
            dispatch('gameLeft');
        }
    }

    $: playerSlots = game?.pendingConfiguration?.playerSlots || [];
    // Count actually open slots (Open slots that don't have a player yet)
    $: openSlots = playerSlots.filter(s => {
        if (s.type !== 'Open') return false;
        // Check if this open slot has been filled by a player
        return !game?.players?.some((p: any) => p.slotIndex === s.slotIndex);
    }).length;
    $: filledSlots = playerSlots.filter(s => {
        if (s.type === 'Set' || s.type === 'AI') return true;
        if (s.type === 'Open') {
            // Open slot is filled if a player exists for it
            return game?.players?.some((p: any) => p.slotIndex === s.slotIndex);
        }
        return false;
    }).length;
    $: activePlayerCount = playerSlots.filter(s => s.type === 'Set' || s.type === 'AI').length;
    $: joinedPlayerCount = game?.players?.length ?? 0;
    $: neutralPlanets = game?.pendingConfiguration?.settings?.neutralPlanetCount ?? 8;
    $: totalPlanets = activePlayerCount + neutralPlanets;

    // Ad configuration
    $: adUnitId = import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '';
    $: showAds = adUnitId && !loading && game;
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room" data-testid="waiting-room">
        <header>
            <h1>🌌 Waiting Room</h1>
            <div class="game-info">
                <span class="game-id">Game: {gameId}</span>
                <ConnectionStatus {isConnected} size="sm" />
            </div>
        </header>

        {#if error}
            <div class="error">{error}</div>
        {/if}

        <div class="content">
            {#if currentPlayerId === null}
                <div class="join-container">
                    <NameInput
                        bind:value={playerName}
                        title="Join this game"
                        placeholder="Commander name..."
                        buttonText={joinLoading ? 'Joining...' : 'Join game'}
                        loading={joinLoading}
                        error={joinError}
                        autofocus={true}
                        onsubmit={handleNameSubmit}
                    />
                </div>
            {/if}

            <PlayerSlotsList {playerSlots} {currentPlayerId} {filledSlots} />

            <GameSettingsDisplay
                settings={game?.pendingConfiguration?.settings || {}}
                {neutralPlanets}
                {totalPlanets}
            />

            <div class="status-message">
                {#if game?.rematchArrivedSlots !== undefined}
                    <p>{REMATCH_WAITING_TEXT}</p>
                    {#if isCreator}
                        <p class="share-hint">The host can also start early.</p>
                    {/if}
                {:else if openSlots > 0}
                    <p>⏳ Waiting for {openSlots} more player{openSlots !== 1 ? 's' : ''}...</p>
                    <p class="share-hint">
                        Invite friends (game <strong>{gameId}</strong>):
                        <span class="share-id">
                            <InviteLinkButton {gameId} shareTitle="Join my Galactic Conflict game" />
                        </span>
                    </p>
                {:else}
                    <p class="ready">🚀 All players ready!</p>
                {/if}
            </div>

            {#if joinedPlayerCount === 1}
                <PlayWindowBanner schedule={playWindows} variant="waiting" />
            {/if}
        </div>

        <footer>
            {#if isCreator && (openSlots > 0 || game?.rematchArrivedSlots !== undefined)}
                <button class="start-btn" data-testid="start-game-btn" on:click={handleStartGame} disabled={loading}>
                    {loading
                        ? 'Starting...'
                        : openSlots > 0
                          ? 'Start Anyway'
                          : 'Start Game'}
                </button>
            {/if}
            <button class="leave-btn" on:click={handleLeaveGame} disabled={joinLoading}>
                {currentPlayerId === null ? 'Back to lobby' : 'Leave Game'}
            </button>
        </footer>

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

    .join-container {
        margin-bottom: 1.25rem;
        padding: 1rem;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.35);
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

    .ad-container {
        margin-top: 1.5rem;
        padding-top: 1.5rem;
        border-top: 1px solid rgba(71, 85, 105, 0.3);
        display: flex;
        justify-content: center;
    }
</style>
