<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { GameInstructionsModal, Lobby, useLobbyWebSocket } from 'shared-ui';
    import Home from '$lib/components/home/Home.svelte';
    import GameConfiguration from '$lib/components/configuration/GameConfiguration.svelte';
    import JoinGameDialog from '$lib/components/lobby/JoinGameDialog.svelte';
    import NameInputDialog from '$lib/components/lobby/NameInputDialog.svelte';
    import GameCard from '$lib/components/lobby/GameCard.svelte';
import { loadPlayerName, saveGameCreator, savePlayerName } from '$lib/client/stores/clientStorage';
import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
import { VERSION } from '$lib/version';
import { getErrorMessageFromJson, isRecord } from '$lib/utils/apiResponse';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerSetup } from '$lib/game/types';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let previousView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');
    let games: {
        gameId: string;
        status: string;
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
        players?: unknown[];
        pendingConfiguration?: unknown;
        [key: string]: unknown;
    }[] = $state([]);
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

    // Load games when entering lobby
    $effect(() => {
        if (currentView === 'lobby' && !showNameInput) {
            loadGames();
        }
    });

    // Fallback polling: refresh list every 4s when in lobby (WebSocket push can fail to arrive)
    const LOBBY_POLL_MS = 4000;
    $effect(() => {
        if (currentView !== 'lobby' || showNameInput) return;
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
        if (message?.event === 'gameCreated' && message?.game) {
            const g = message.game;
            const newGame = {
                gameId: g.gameId,
                status: g.status,
                playerCount: g.playerCount,
                maxPlayers: g.maxPlayers,
                createdAt: g.createdAt,
                players: g.players,
                pendingConfiguration: g.pendingConfiguration
            };
            const exists = games.some((x) => x.gameId === newGame.gameId);
            if (!exists) {
                const now = Date.now();
                games = [
                    newGame,
                    ...games
                ].sort((a, b) => (now - (a.createdAt || 0)) - (now - (b.createdAt || 0)));
            }
        }
        loadGames(
            message?.event === 'gameCreated' && message?.game
                ? (message.game as (typeof games)[0])
                : undefined
        );
    }

    async function loadGames(optimisticGame?: (typeof games)[0]) {
        // Only show loading indicator on initial load, not on subsequent polls
        if (isInitialLoad) {
            loading = true;
        }
        error = null;
        try {
            const response = await fetch('/api/game/list');
            const data: unknown = await response.json().catch(() => null);
            let loadedGames = isRecord(data) && Array.isArray(data.games)
                ? (data.games as typeof games)
                : [];
            if (optimisticGame && !loadedGames.some((x) => x.gameId === optimisticGame.gameId)) {
                loadedGames = [optimisticGame, ...loadedGames];
            }
            const now = Date.now();
            games = loadedGames.sort((a, b) => {
                const durationA = now - (a.createdAt || 0);
                const durationB = now - (b.createdAt || 0);
                return durationA - durationB;
            });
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
        if (!pendingJoinGameId || pendingJoinSlotIndex === null) {
            return;
        }

        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex;
        showJoinDialog = false;

        try {
            const name = playerName || 'Player';
            const response = await fetch(`/api/game/${gameId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: name,
                    playerSetup,
                    slotIndex
                })
            });

            if (!response.ok) {
                const errorData: unknown = await response.json().catch(() => null);
                throw new Error(getErrorMessageFromJson(errorData) ?? 'Failed to join game');
            }

            const data: unknown = await response.json().catch(() => null);
            if (!isRecord(data)) throw new Error('Invalid join response');

            const playerId =
                typeof data.playerId === 'string'
                    ? data.playerId
                    : typeof data.playerSlotIndex === 'number'
                        ? String(data.playerSlotIndex)
                        : '';

            const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : slotIndex;

            saveGameCreator(gameId, {
                playerId,
                playerSlotIndex,
                playerName: name,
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

    async function handleGameCreated(payload: { playerSlots: any[]; config: any; playerSetup: any }) {
        try {
            const companyName =
                payload?.playerSetup?.companyName && String(payload.playerSetup.companyName).trim()
                    ? String(payload.playerSetup.companyName).trim()
                    : 'Player';

            const response = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: companyName,
                    playerSetup: payload.playerSetup,
                    config: payload.config,
                    playerSlots: payload.playerSlots
                })
            });

            const data: unknown = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(getErrorMessageFromJson(data) ?? 'Failed to create game');
            }
            if (!isRecord(data)) throw new Error('Invalid create game response');

            const gameId = typeof data.gameId === 'string' ? data.gameId : '';
            const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : 0;
            const playerId = typeof data.playerId === 'string' ? data.playerId : '';

            if (!gameId || !gameId.startsWith('its-')) {
                throw new Error(`Invalid game ID format: ${gameId || '(empty)'}`);
            }

            saveGameCreator(gameId, {
                playerId,
                playerSlotIndex,
                playerName: companyName,
                isCreator: true
            });

            if (typeof window !== 'undefined') {
                localStorage.setItem('its_player_setup', JSON.stringify(payload.playerSetup));
            }

            await goto(`/game/${gameId}`);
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
