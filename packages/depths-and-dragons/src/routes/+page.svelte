<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { useLobbyWebSocket, Home, Button } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { OpenGamesManager } from '$lib/components/lobby/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import JoinGameDialog from '$lib/components/lobby/JoinGameDialog.svelte';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';
    import DndInstructionsModal from '$lib/components/modals/DndInstructionsModal.svelte';
    import HostAuthStatus from '$lib/components/lobby/HostAuthStatus.svelte';
    import HomeNameScreen from '$lib/components/lobby/HomeNameScreen.svelte';
    import DndLobbyPage from '$lib/components/lobby/DndLobbyPage.svelte';
    import {
        resolveHomeNewGameNavigation,
        resolveJoinByGameIdStatus
    } from '$lib/client/homeNavigation';
    import {
        getClientErrorMessage,
        persistSlotClaimAndNavigate
    } from '$lib/client/game/slotClaimNavigation';
    import type { PlayerSetup } from '@dnd/game-core/types';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_TITLE
    } from '$lib/config/gameBranding';

    const storage = createClientStorage({ prefix: 'dnd_' });

    let { data } = $props();

    type View = 'name' | 'home' | 'lobby';

    function goConfigureNewGame() {
        void goto(resolveHomeNewGameNavigation({
            emailVerified: !!data.user?.emailVerified,
            isEntitled: data.isEntitled
        }));
    }

    let view = $state<View>('name');
    let showNameInput = $state(true);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | null>(null);
    let games = $state<import('$lib/components/lobby/OpenGamesManager').OpenGameDisplay[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let showInstructionsModal = $state(false);
    let showStats = $state(false);
    let showJoinDialog = $state(false);
    let pendingJoinGameId = $state<string | null>(null);
    let pendingJoinSlotIndex = $state<number | null>(null);

    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: GAME_IDENTIFIER,
        onUpdate: (message) => gamesManager?.handleLobbyUpdate(message),
        enabled: () => view === 'lobby' && !!gamesManager,
        onConnectionChange: (connected) => {
            if (gamesManager) gamesManager.wsConnected.set(connected);
        }
    });

    function initGamesManager() {
        if (gamesManager) return;
        gamesManager = new OpenGamesManager();
        gamesManager.onJoinRequested = (gameId, slotIndex) => {
            pendingJoinGameId = gameId;
            pendingJoinSlotIndex = slotIndex;
            showJoinDialog = true;
        };
        unsub = [
            gamesManager.games.subscribe((v) => (games = v)),
            gamesManager.loading.subscribe((v) => (loading = v)),
            gamesManager.error.subscribe((v) => (error = v)),
            gamesManager.wsConnected.subscribe((v) => (wsConnected = v))
        ];
        gamesManager.loadOpenGames();
    }

    onMount(() => {
        const name = storage.loadPlayerName();
        if (name?.trim()) {
            playerName = name.trim();
            showNameInput = false;
            view = 'home';
        }
    });

    onDestroy(() => {
        unsub.forEach((f) => f());
        gamesManager?.destroy();
    });

    function handleNameSubmit(name: string) {
        playerName = name.trim();
        storage.savePlayerName(name);
        showNameInput = false;
        view = 'home';
    }

    function handleNameChange(name: string) {
        playerName = name;
        storage.savePlayerName(name);
    }

    function goToLobby() {
        view = 'lobby';
        initGamesManager();
    }

    async function handleJoinByGameId(gameId: string) {
        if (!playerName.trim() || !gameId.trim()) return;
        error = null;
        try {
            const game = await GameApiClient.getGameState(gameId.trim());
            const slot = game.players.findIndex((p) => !p.name.trim());
            const result = resolveJoinByGameIdStatus(game.status, slot);
            if (result.type === 'goToGame') {
                await goto(`/game/${gameId.trim()}`);
                return;
            }
            if (result.type === 'error') {
                throw new Error(result.message);
            }
            pendingJoinGameId = gameId.trim();
            pendingJoinSlotIndex = result.slotIndex;
            showJoinDialog = true;
        } catch (e) {
            error = getClientErrorMessage(e, 'Failed to join game');
        }
    }

    function clearPendingJoin() {
        showJoinDialog = false;
        pendingJoinGameId = null;
        pendingJoinSlotIndex = null;
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId || pendingJoinSlotIndex === null) return;
        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex;
        clearPendingJoin();
        error = null;
        if (!playerName.trim()) {
            error = 'Enter your name first';
            return;
        }
        try {
            const result = await GameApiClient.joinGame(
                gameId,
                playerSetup,
                slotIndex,
                crypto.randomUUID()
            );
            await persistSlotClaimAndNavigate(gameId, result, playerSetup);
        } catch (e) {
            error = getClientErrorMessage(e, 'Failed to join game');
        }
    }
</script>

<JoinGameDialog
    isOpen={showJoinDialog}
    {playerName}
    onsubmit={handleJoinDialogSubmit}
    onclose={clearPendingJoin}
/>

{#if showInstructionsModal}
    <DndInstructionsModal
        isOpen={showInstructionsModal}
        userName={playerName || undefined}
        onClose={() => (showInstructionsModal = false)}
    />
{/if}

{#if view === 'name'}
    <HomeNameScreen bind:playerName onsubmit={handleNameSubmit} />
{:else if view === 'home'}
    <Home
        gameTitle={GAME_TITLE}
        tagline={GAME_HOME_TAGLINE}
        titleGradient={['#fbbf24', '#b45309']}
        backgroundImageSrc="/images/home-bg.png"
        backgroundGradient="linear-gradient(145deg, rgba(12, 10, 9, 0.53), rgba(28, 25, 23, 0.41))"
        onPlayLobby={goToLobby}
        onConfigureNewGame={goConfigureNewGame}
        onHowToPlay={() => (showInstructionsModal = true)}
        onJoin={handleJoinByGameId}
    >
        {#snippet statsButton()}
            <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
        {/snippet}

        {#snippet statsModal()}
            <HistoricalStatsModal bind:isOpen={showStats} />
        {/snippet}
    </Home>
    <HostAuthStatus user={data.user} />
    {#if error}
        <p class="home-err">{error}</p>
    {/if}
{:else}
    <DndLobbyPage
        {playerName}
        {showNameInput}
        {games}
        {loading}
        {error}
        {wsConnected}
        {gamesManager}
        onConfigureNewGame={goConfigureNewGame}
        onBackHome={() => (view = 'home')}
        onHowToPlay={() => (showInstructionsModal = true)}
        onNameSubmit={handleNameSubmit}
        onNameChange={handleNameChange}
        onRetry={() => gamesManager?.loadOpenGames()}
    />
{/if}

<style>
    .home-err {
        text-align: center;
        color: #f87171;
        font-size: 0.85rem;
        margin: -2rem 1rem 2rem;
    }
</style>
