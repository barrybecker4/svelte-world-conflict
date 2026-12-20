<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        GameInstructionsModal,
        Lobby,
        NameInput,
        PlatformAuthChip,
        resolveLobbyPlayerName,
        shouldOpenLobbyView,
        useLobbyWebSocket,
        Button
    } from 'shared-ui';
    import Home from '#lib/components/home/Home.svelte';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import { OpenGamesManager, type OpenGame } from '#lib/components/lobby/OpenGamesManager.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { saveGameCreator, loadPlayerName, savePlayerName } from '#lib/client/storage/clientStorage.js';
    import { GameApiClient } from '#lib/client/api/GameApiClient.js';
    import { logger } from 'multiplayer-framework/shared';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { SPLASH_COPY } from '#lib/game/constants/splashCopy.js';

    type View = 'home' | 'lobby' | 'configure';

    let { data } = $props();

    let currentView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let showStats = $state(false);
    let playerName = $state('');
    let showNameInput = $state(false);
    let gamesManager = $state<OpenGamesManager | undefined>(undefined);
    let games: OpenGame[] = $state([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let connectionError = $state<string | null>(null);
    let wsConnected = $state(false);
    let pendingCreate: {
        playerSlots: unknown[];
        settings: {
            matchMinutes: number;
            renderMethod: string;
            powerRegenPerSec: number;
            spawnSpeed: number;
            viscosity: number;
            maxParticles: number;
            gridN: number;
        };
    } | null = null;

    let unsubGames: (() => void) | undefined;
    let unsubLoading: (() => void) | undefined;
    let unsubError: (() => void) | undefined;
    let unsubWsConnected: (() => void) | undefined;

    function initializeGamesManager() {
        gamesManager = new OpenGamesManager();
        void gamesManager.loadOpenGames();

        unsubGames = gamesManager.games.subscribe(value => {
            games = value;
        });
        unsubLoading = gamesManager.loading.subscribe(value => {
            loading = value;
        });
        unsubError = gamesManager.error.subscribe(value => {
            error = value;
        });
        unsubWsConnected = gamesManager.wsConnected.subscribe(value => {
            wsConnected = value;
        });
    }

    onMount(async () => {
        const resolved = resolveLobbyPlayerName(loadPlayerName(), data.user?.displayName ?? null);
        if (resolved.playerName) {
            playerName = resolved.playerName;
            showNameInput = false;
            if (resolved.prefilledFromPlatform || resolved.nameConfirmed) {
                savePlayerName(resolved.playerName);
            }
        }
        initializeGamesManager();
        if (shouldOpenLobbyView()) currentView = 'lobby';
    });

    const lobbySocket = useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'splash',
        onUpdate: message => {
            gamesManager?.handleLobbyUpdate(message);
        },
        enabled: () => (currentView === 'home' || currentView === 'lobby') && !showNameInput && !!gamesManager,
        onConnectionChange: connected => {
            if (connected) connectionError = null;
            gamesManager?.wsConnected.set(connected);
        },
        onError: err => {
            connectionError = err.message;
        }
    });

    onDestroy(() => {
        unsubGames?.();
        unsubLoading?.();
        unsubError?.();
        unsubWsConnected?.();
        gamesManager?.destroy();
    });

    function handleNameSubmitFromInput({ name }: { name: string }) {
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        if (!gamesManager) initializeGamesManager();
        const detail = pendingCreate;
        pendingCreate = null;
        if (detail) void handleGameCreated(detail);
    }

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
    }

    function handleRetry() {
        if (!wsConnected) void lobbySocket.reconnect();
        else connectionError = null;
        void gamesManager?.loadOpenGames();
    }

    function goHome() {
        currentView = 'home';
    }

    async function handleGameCreated(detail: {
        playerSlots: unknown[];
        settings: {
            matchMinutes: number;
            renderMethod: string;
            powerRegenPerSec: number;
            spawnSpeed: number;
            viscosity: number;
            maxParticles: number;
            gridN: number;
        };
    }) {
        if (!playerName.trim()) {
            pendingCreate = detail;
            showNameInput = true;
            return;
        }
        try {
            const result = await GameApiClient.createGame({
                playerName,
                gameType: 'MULTIPLAYER',
                playerSlots: detail.playerSlots,
                settings: detail.settings
            });

            saveGameCreator(result.gameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name,
                isCreator: true
            });

            await goto(playPath(result.gameId));
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to create game';
            logger.error(error);
        }
    }
</script>

<svelte:head>
    <title>{SPLASH_COPY.gameTitle}</title>
</svelte:head>

{#if showNameInput}
    <div class="name-entry-screen">
        <NameInput onsubmit={handleNameSubmitFromInput} title="Enter Your Name" showBackToGames={true} />
    </div>
{:else}
    <div class="page">
        {#if currentView === 'home'}
            <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
            <Home
                openGamesCount={games.length}
                onPlayLobby={() => (currentView = 'lobby')}
                onConfigureNewGame={() => (currentView = 'configure')}
                onHowToPlay={() => (showInstructionsModal = true)}
            >
                {#snippet statsButton()}
                    <Button
                        variant="ghost"
                        size="sm"
                        onclick={() => (showStats = true)}
                        data-testid="historical-stats-btn"
                    >
                        Historical stats
                    </Button>
                {/snippet}
                {#snippet statsModal()}
                    <HistoricalStatsModal bind:isOpen={showStats} />
                {/snippet}
            </Home>
        {:else if currentView === 'configure'}
            <GameConfiguration onBackHome={goHome} onGameCreated={handleGameCreated} />
        {:else if currentView === 'lobby'}
            <Lobby
                gameTitle={SPLASH_COPY.gameTitle}
                maxPlayers={SPLASH_CONSTANTS.MAX_PLAYERS}
                {playerName}
                showNameInput={false}
                {games}
                {loading}
                error={error ?? connectionError}
                {wsConnected}
                {gamesManager}
                joinMode="single"
                joinPrompt="join an open game"
                onCreateGame={() => (currentView = 'configure')}
                onNameSubmit={handleNameSubmit}
                onNameChange={name => {
                    playerName = name;
                    savePlayerName(name);
                }}
                onRetry={handleRetry}
                onbackHome={goHome}
                onhowToPlay={() => (showInstructionsModal = true)}
            />
        {/if}
    </div>
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={SPLASH_COPY.gameTitle}
        userName={playerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
    />
{/if}

<style>
    .name-entry-screen {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background-image:
            linear-gradient(135deg, rgba(2, 6, 23, 0.7) 0%, rgba(8, 47, 73, 0.55) 100%),
            url('/images/splash-home-bg.png');
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    }

    .page {
        min-height: 100vh;
    }

    :global(.lobby-overlay) {
        background-image:
            linear-gradient(135deg, rgba(2, 6, 23, 0.74) 0%, rgba(8, 47, 73, 0.62) 100%),
            url('/images/splash-home-bg.png');
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    }
</style>
