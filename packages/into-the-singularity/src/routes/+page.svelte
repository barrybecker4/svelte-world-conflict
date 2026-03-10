<script lang="ts">
    import { onMount } from 'svelte';
    import { GameInstructionsModal, Lobby, useLobbyWebSocket } from 'shared-ui';
    import Home from '$lib/components/home/Home.svelte';
    import GameConfiguration from '$lib/components/configuration/GameConfiguration.svelte';
    import JoinGameDialog from '$lib/components/lobby/JoinGameDialog.svelte';
    import NameInputDialog from '$lib/components/lobby/NameInputDialog.svelte';
    import GameCard from '$lib/components/lobby/GameCard.svelte';
    import { fetchGamesForLobby, submitJoinGame, submitCreateGame } from '$lib/routes/home/lobbyState';
    import type { LobbyGame, GameCreatedPayload } from '$lib/routes/home/lobbyState';
    import { loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { PlayerSetup } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';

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

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'into-the-singularity',
        onUpdate: (msg) => {
            if (msg?.event === 'gameCreated' && msg?.game) {
                const g = msg.game as LobbyGame;
                if (!games.some(x => x.gameId === g.gameId)) {
                    games = [g, ...games].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
                }
            } else {
                loadGamesWithRetry();
            }
        },
        enabled: () => currentView === 'lobby' && !showNameInput,
        onError: (err) => {
            error = `WebSocket connection failed: ${err.message}. Please refresh the page.`;
            logger.error('[Lobby] WebSocket connection failed:', err);
        }
    });

    onMount(() => {
        const stored = loadPlayerName();
        if (stored) {
            playerName = stored;
            userName = stored;
            showNameInput = false;
            loadGamesWithRetry();
        }
    });

    async function loadGames() {
        if (isInitialLoad) loading = true;
        error = null;
        try {
            const result = await fetchGamesForLobby();
            games = result.games;
            if (result.error) error = result.error;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load games';
            logger.error('Failed to load games:', err);
        } finally {
            loading = false;
            isInitialLoad = false;
        }
    }

    async function loadGamesWithRetry() {
        await loadGames();
        if (games.length === 0) {
            setTimeout(() => loadGames(), 1000);
        }
    }

    function setView(next: View) {
        previousView = currentView;
        currentView = next;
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

    function handleGameJoin(event: { gameId: string; slotIndex: number }) {
        handleJoinGame(event.gameId, event.slotIndex);
    }

    function openHowToPlay() {
        userName = loadPlayerName() || '';
        showInstructionsModal = true;
    }

    function handleInstructionsComplete() {
        showInstructionsModal = false;
    }

    function handleConfigurationClose() {
        setView(previousView === 'configure' ? 'home' : previousView);
    }

    async function handleGameCreated(payload: GameCreatedPayload) {
        const result = await submitCreateGame(payload, () => setView(previousView === 'configure' ? 'home' : previousView));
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
    <Home
        onPlayLobby={() => setView('lobby')}
        onConfigureNewGame={() => setView('configure')}
        onHowToPlay={openHowToPlay}
    />
{/if}

{#if currentView === 'lobby'}
    {#if showNameInput}
        <NameInputDialog
            bind:playerName
            onSubmit={handleNameSubmit}
        />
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
    <GameConfiguration
        onclose={handleConfigurationClose}
        ongameCreated={handleGameCreated}
    />
{/if}
