<script lang="ts">
    import { browser } from '$app/environment';
    import { onMount } from 'svelte';
    import { GameInstructionsModal, Lobby, useLobbyWebSocket } from 'shared-ui';
    import Home from '$lib/components/home/Home.svelte';
    import GameConfiguration from '$lib/components/configuration/GameConfiguration.svelte';
    import JoinGameDialog from '$lib/components/lobby/JoinGameDialog.svelte';
    import NameInputDialog from '$lib/components/lobby/NameInputDialog.svelte';
    import GameCard from '$lib/components/lobby/GameCard.svelte';
    import {
        fetchGamesForLobby,
        getOptimisticGameFromMessage,
        mergeOptimisticIntoGames,
        submitJoinGame,
        submitCreateGame,
        type GameCreatedPayload,
        type LobbyGame
    } from '$lib/routes/home/lobbyState';
    import { loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import type { PlayerSetup } from '$lib/game/types';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let previousView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');
    let games = $state<LobbyGame[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let playerName = $state('');
    let showNameInput = $state(true);
    let showJoinDialog = $state(false);
    let pendingJoinGameId = $state<string | null>(null);
    let pendingJoinSlotIndex = $state<number | null>(null);
    let isInitialLoad = $state(true);

    onMount(() => {
        const storedName = loadPlayerName();
        userName = storedName ?? '';
        if (storedName) {
            playerName = storedName;
            showNameInput = false;
            loadGames();
        }
    });

    $effect(() => {
        if (!browser || currentView !== 'lobby' || showNameInput) return;
        loadGames();
    });

    const LOBBY_POLL_MS = 2000;
    $effect(() => {
        if (!browser || currentView !== 'lobby' || showNameInput) return;
        const intervalId = setInterval(() => loadGames(), LOBBY_POLL_MS);
        return () => clearInterval(intervalId);
    });

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'into-the-singularity',
        onUpdate: handleLobbyUpdate,
        enabled: () => currentView === 'lobby' && !showNameInput
    });

    function handleLobbyUpdate(message?: import('multiplayer-framework/shared').LobbyUpdateMessage) {
        const optimisticGame = getOptimisticGameFromMessage(message);
        if (optimisticGame) {
            games = mergeOptimisticIntoGames(games, optimisticGame);
        }
        loadGames(optimisticGame);
    }

    async function loadGames(optimisticGame?: LobbyGame) {
        if (isInitialLoad) loading = true;
        error = null;
        const result = await fetchGamesForLobby(optimisticGame);
        games = result.games;
        error = result.error;
        loading = false;
        isInitialLoad = false;
    }

    function handleJoinGame(gameId: string, slotIndex: number) {
        pendingJoinGameId = gameId;
        pendingJoinSlotIndex = slotIndex;
        showJoinDialog = true;
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId || pendingJoinSlotIndex === null) return;
        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex;
        showJoinDialog = false;
        const result = await submitJoinGame(gameId, slotIndex, playerName, playerSetup);
        if (result.error) {
            error = result.error;
            pendingJoinGameId = null;
            pendingJoinSlotIndex = null;
        }
    }

    function handleJoinDialogClose() {
        showJoinDialog = false;
        pendingJoinGameId = null;
        pendingJoinSlotIndex = null;
    }

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        loadGames();
    }

    function handleNameChange(name: string) {
        playerName = name;
        savePlayerName(name);
    }

    function handleGameJoin(
        event: { gameId: string; slotIndex: number } | CustomEvent<{ gameId: string; slotIndex: number }>
    ) {
        const gameId = 'detail' in event ? event.detail.gameId : event.gameId;
        const slotIndex = 'detail' in event ? event.detail.slotIndex : event.slotIndex;
        handleJoinGame(gameId, slotIndex);
    }

    function setView(next: View) {
        previousView = currentView;
        currentView = next;
    }

    function openHowToPlay() {
        const name = loadPlayerName();
        userName = name || '';
        showInstructionsModal = true;
    }

    function handleInstructionsComplete() {
        showInstructionsModal = false;
    }

    function handleConfigurationClose() {
        currentView = previousView === 'configure' ? 'home' : previousView;
    }

    async function handleGameCreated(payload: GameCreatedPayload) {
        const fallback = () => {
            currentView = previousView === 'configure' ? 'home' : previousView;
        };
        const result = await submitCreateGame(payload, fallback);
        if (result.error) {
            alert(`Failed to create game: ${result.error}`);
        }
    }
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Into the Singularity™"
        subtitle="An AI-era economic strategy game"
        {userName}
        version={VERSION}
        oncomplete={handleInstructionsComplete}
    />
{/if}

{#if currentView === 'home'}
    <Home onPlayLobby={() => setView('lobby')} onConfigureNewGame={() => setView('configure')} onHowToPlay={openHowToPlay} />
{/if}

{#if currentView === 'lobby'}
    {#if showNameInput}
        <NameInputDialog {playerName} onSubmit={handleNameSubmit} />
    {:else}
        <JoinGameDialog
            isOpen={showJoinDialog}
            {playerName}
            onsubmit={handleJoinDialogSubmit}
            onclose={handleJoinDialogClose}
        />
        <Lobby
            gameTitle="Into the Singularity™"
            {playerName}
            showNameInput={false}
            games={games as { gameId: string; status: string; playerCount: number; maxPlayers: number; createdAt: number; players?: { slotIndex: number; name: string }[] }[]}
            {loading}
            {error}
            useGameCard={true}
            onNameSubmit={handleNameSubmit}
            onNameChange={handleNameChange}
            onJoinGame={handleJoinGame}
            onRetry={loadGames}
            onbackHome={() => setView('home')}
            onhowToPlay={openHowToPlay}
        >
            {#snippet gameCardSlot(game)}
                <GameCard {game} onjoin={handleGameJoin} />
            {/snippet}
        </Lobby>
    {/if}
{/if}

{#if currentView === 'configure'}
    <GameConfiguration onclose={handleConfigurationClose} ongameCreated={handleGameCreated} />
{/if}
