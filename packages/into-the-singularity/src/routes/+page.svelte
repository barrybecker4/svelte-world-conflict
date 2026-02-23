<script lang="ts">
    import { browser } from '$app/environment';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { GameInstructionsModal, Lobby, useLobbyWebSocket } from 'shared-ui';
    import Home from '$lib/components/home/Home.svelte';
    import GameConfiguration from '$lib/components/configuration/GameConfiguration.svelte';
    import JoinGameDialog from '$lib/components/lobby/JoinGameDialog.svelte';
    import NameInputDialog from '$lib/components/lobby/NameInputDialog.svelte';
    import GameCard from '$lib/components/lobby/GameCard.svelte';
    import {
        createGame,
        fetchGamesList,
        joinGame,
        sortGamesByCreatedAt,
        type GameCreatedPayload,
        type LobbyGame
    } from '$lib/client/lobby/lobbyApi';
    import { loadPlayerName, saveGameCreator, savePlayerName } from '$lib/client/stores/clientStorage';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import type { PlayerSetup } from '$lib/game/types';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
    import { logger } from 'multiplayer-framework/shared';

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let previousView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');
    let games = $state<LobbyGame[]>([]);
    let loading = $state(true);
    let error: string | null = $state(null);
    let playerName = $state('');
    let showNameInput = $state(true);
    let showJoinDialog = $state(false);
    let pendingJoinGameId: string | null = $state(null);
    let pendingJoinSlotIndex: number | null = $state(null);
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

    // Load games when entering lobby (browser only — avoid fetch during SSR)
    $effect(() => {
        if (!browser || currentView !== 'lobby' || showNameInput) return;
        loadGames();
    });

    // Fallback polling: refresh list when in lobby (WebSocket push can fail; KV can be eventually consistent)
    const LOBBY_POLL_MS = 2000;
    $effect(() => {
        if (!browser || currentView !== 'lobby' || showNameInput) return;
        const id = setInterval(() => loadGames(), LOBBY_POLL_MS);
        return () => clearInterval(id);
    });

    // Use WebSocket for real-time lobby updates (matches world-conflict, galactopoly - no onError)
    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'into-the-singularity',
        onUpdate: handleLobbyUpdate,
        enabled: () => currentView === 'lobby' && !showNameInput
    });

    function handleLobbyUpdate(message?: LobbyUpdateMessage) {
        const optimisticGame =
            message?.event === 'gameCreated' && message?.game
                ? (message.game as LobbyGame)
                : undefined;
        if (optimisticGame && !games.some(x => x.gameId === optimisticGame.gameId)) {
            games = sortGamesByCreatedAt([optimisticGame, ...games]);
        }
        loadGames(optimisticGame);
    }

    async function loadGames(optimisticGame?: LobbyGame) {
        if (isInitialLoad) loading = true;
        error = null;
        try {
            const result = await fetchGamesList(optimisticGame);
            games = result.games;
            error = result.error;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load games';
            logger.error('Failed to load games:', err);
        } finally {
            loading = false;
            isInitialLoad = false;
        }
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

        try {
            const { playerId, playerSlotIndex } = await joinGame(
                gameId,
                slotIndex,
                playerName,
                playerSetup
            );
            saveGameCreator(gameId, {
                playerId,
                playerSlotIndex,
                playerName: playerName || 'Player',
                isCreator: false
            });
            await goto(`/game/${gameId}`);
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to join game';
            logger.error('Failed to join game:', err);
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

    function handleGameJoin(event: { gameId: string; slotIndex: number } | CustomEvent<{ gameId: string; slotIndex: number }>) {
        const gameId = 'detail' in event ? event.detail.gameId : event.gameId;
        const slotIndex = 'detail' in event ? event.detail.slotIndex : event.slotIndex;
        handleJoinGame(gameId, slotIndex);
    }

    function setView(next: View) {
        previousView = currentView;
        currentView = next;
    }

    function openHowToPlay() {
        userName = loadPlayerName() || '';
        showInstructionsModal = true;
    }

    function handleInstructionsComplete() {
        showInstructionsModal = false;
    }

    function handleConfigurationClose() {
        currentView = previousView === 'configure' ? 'home' : previousView;
    }

    async function handleGameCreated(payload: GameCreatedPayload) {
        try {
            const result = await createGame(payload);
            const companyName =
                payload?.playerSetup?.companyName && String(payload.playerSetup.companyName).trim()
                    ? String(payload.playerSetup.companyName).trim()
                    : 'Player';

            saveGameCreator(result.gameId, {
                playerId: result.playerId,
                playerSlotIndex: result.playerSlotIndex,
                playerName: companyName,
                isCreator: true
            });
            localStorage.setItem('its_player_setup', JSON.stringify(payload.playerSetup));
            await goto(`/game/${result.gameId}`);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            logger.error('Failed to create game:', err);
            alert(`Failed to create game: ${message}`);
            currentView = previousView === 'configure' ? 'home' : previousView;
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
            playerName={playerName}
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
            onbackHome={() => {
                setView('home');
            }}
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
