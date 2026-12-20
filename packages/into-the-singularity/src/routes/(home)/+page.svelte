<script lang="ts">
    import { untrack } from 'svelte';
    import { GameInstructionsModal, Lobby, PlatformAuthChip, useLobbyWebSocket } from 'shared-ui';
    import Home from '#lib/components/home/Home.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import JoinGameDialog from '#lib/components/lobby/JoinGameDialog.svelte';
    import NameInputDialog from '#lib/components/lobby/NameInputDialog.svelte';
    import GameCard from '#lib/components/lobby/GameCard.svelte';
    import { asLobbyGamesForSharedUi } from '#lib/routes/home/homeLobbyWebSocket.js';
    import type { LobbyGame } from '#lib/routes/home/lobbyState.js';
    import { targetViewAfterLeavingConfigure } from '#lib/routes/home/homePageNavigation.js';
    import { useLobbyPage, type View } from '#lib/routes/home/useLobbyPage.svelte';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { logger } from 'multiplayer-framework/shared';

    let { data } = $props();

    let currentView = $state<View>('home');
    let previousView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');
    let games = $state<LobbyGame[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let playerName = $state('');
    let showNameInput = $state(false);
    let showJoinDialog = $state(false);
    const lobbyGames = $derived(asLobbyGamesForSharedUi(games));

    function setView(next: View) {
        previousView = currentView;
        currentView = next;
        if (next === 'configure') {
            error = null;
        }
    }

    const lobby = useLobbyPage({
        platformDisplayName: untrack(() => data.user?.displayName ?? null),
        setView,
        getPlayerName: () => playerName,
        setPlayerName: name => {
            playerName = name;
        },
        setShowNameInput: show => {
            showNameInput = show;
        },
        getGames: () => games,
        setGames: next => {
            games = next;
        },
        setLoading: v => {
            loading = v;
        },
        setError: e => {
            error = e;
        },
        setShowInstructionsModal: show => {
            showInstructionsModal = show;
        },
        setUserName: name => {
            userName = name;
        },
        setShowJoinDialog: show => {
            showJoinDialog = show;
        },
        onConfigurationClose: () => {
            error = null;
            setView(targetViewAfterLeavingConfigure(previousView));
        }
    });

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'into-the-singularity',
        onUpdate: msg => {
            lobby.handleLobbyUpdate(msg);
        },
        enabled: () => currentView === 'home' || currentView === 'lobby',
        onError: err => {
            error = `WebSocket connection failed: ${err.message}. Please refresh the page.`;
            logger.error('[Lobby] WebSocket connection failed:', err);
        }
    });
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Into the Singularity™"
        subtitle="An AI-era economic strategy game"
        {userName}
        version={VERSION}
        oncomplete={lobby.handleInstructionsComplete}
    />
{/if}

{#if currentView === 'home'}
    <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
    <Home
        openGamesCount={games.length}
        onPlayLobby={() => lobby.setView('lobby')}
        onConfigureNewGame={() => lobby.setView('configure')}
        onHowToPlay={lobby.openHowToPlay}
    />
{/if}

{#if currentView === 'lobby'}
    {#if showNameInput}
        <NameInputDialog bind:playerName onSubmit={lobby.handleNameSubmit} />
    {:else}
        <JoinGameDialog
            isOpen={showJoinDialog}
            {playerName}
            onsubmit={lobby.handleJoinDialogSubmit}
            onclose={lobby.handleJoinDialogClose}
        />
        <Lobby
            gameTitle="Into the Singularity™"
            {playerName}
            showNameInput={false}
            games={lobbyGames}
            {loading}
            {error}
            useGameCard={true}
            joinPrompt="join an open game"
            onNameSubmit={lobby.handleNameSubmit}
            onNameChange={lobby.handleNameChange}
            onJoinGame={lobby.handleJoinGame}
            onCreateGame={() => lobby.setView('configure')}
            onRetry={lobby.loadGames}
            onbackHome={() => lobby.setView('home')}
            onhowToPlay={lobby.openHowToPlay}
        >
            {#snippet gameCardSlot(game)}
                <GameCard {game} onjoin={e => lobby.handleJoinGame(e.gameId)} />
            {/snippet}
        </Lobby>
    {/if}
{/if}

{#if currentView === 'configure'}
    {#if error}
        <div class="bg-gray-900 px-4 py-3 text-center text-sm text-red-400" role="alert">
            {error}
        </div>
    {/if}
    <GameConfiguration onclose={lobby.handleConfigurationClose} ongameCreated={lobby.handleGameCreated} />
{/if}
