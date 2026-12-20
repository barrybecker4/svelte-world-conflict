<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        AdBanner,
        applyLobbyUpdate,
        GameInstructionsModal,
        Lobby,
        NameInput,
        PlatformAuthChip,
        shouldOpenLobbyView,
        useLobbyWebSocket
    } from 'shared-ui';
    import Home from '#lib/components/home/Home.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import GameCard from '#lib/components/lobby/GameCard.svelte';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { saveGameCreator, loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
    import { resolveLobbyPlayerName } from '#lib/client/lobbyPlayerName.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { logger, type LobbyUpdateMessage } from 'multiplayer-framework/shared';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import {
        apiRowToGalacticLobbyGame,
        createGalacticLobbyMergeOptions,
        mergeFetchedGalacticGamesWithExisting,
        type GalacticLobbyGame
    } from '#lib/client/lobby/lobbyState.js';
    import { playWindows } from '#lib/config/playWindows.js';

    let { data } = $props();

    const galacticLobbyMergeOptions = createGalacticLobbyMergeOptions();

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let games = $state<GalacticLobbyGame[]>([]);
    let loading = $state(true);
    let error: string | null = $state(null);
    let playerName = $state('');
    let showNameInput = $state(false);
    let isInitialLoad = $state(true);
    let pendingJoinGameId = $state<string | null>(null);

    // Ad configuration - use environment variable or default
    const adUnitId = import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '';
    const showAds = $derived(adUnitId && (currentView === 'lobby' || currentView === 'configure'));
    let mobileAdVisible = $state(false);

    onMount(async () => {
        const resolved = resolveLobbyPlayerName(loadPlayerName(), data.user?.displayName);
        playerName = resolved.playerName;
        showNameInput = false;
        if (resolved.prefilledFromPlatform) {
            savePlayerName(resolved.playerName);
        }
        await loadGames();
        if (shouldOpenLobbyView()) currentView = 'lobby';
    });

    // Use WebSocket for real-time lobby updates - fail fast if connection fails
    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'galactic-conflict',
        onUpdate: handleLobbyUpdate,
        enabled: () => currentView === 'home' || currentView === 'lobby',
        onError: err => {
            error = `WebSocket connection failed: ${err.message}. Please refresh the page.`;
            logger.error('[Lobby] WebSocket connection failed:', err);
        }
    });

    function handleLobbyUpdate(message?: LobbyUpdateMessage) {
        applyLobbyUpdate(
            {
                getGames: () => games,
                setGames: next => {
                    games = next;
                },
                setLoading: value => {
                    loading = value;
                },
                onFallbackLoad: () => loadGames()
            },
            message,
            galacticLobbyMergeOptions
        );
    }

    async function loadGames() {
        if (isInitialLoad) {
            loading = true;
        }
        error = null;
        try {
            const result = await GameApiClient.getOpenGames();
            const loadedGames = (result.games || []).map((row: Record<string, unknown>) =>
                apiRowToGalacticLobbyGame(row)
            );
            games = mergeFetchedGalacticGamesWithExisting(games, loadedGames);
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load games';
            logger.error('Failed to load games:', err);
        } finally {
            loading = false;
            isInitialLoad = false;
        }
    }

    async function handleJoinGame(gameId: string) {
        if (!playerName.trim()) {
            pendingJoinGameId = gameId;
            showNameInput = true;
            return;
        }
        try {
            const result = await GameApiClient.joinGame(gameId, playerName);
            if (result.success && result.player) {
                saveGameCreator(gameId, {
                    playerId: result.player.slotIndex.toString(),
                    playerSlotIndex: result.player.slotIndex,
                    playerName: result.player.name,
                    isCreator: false
                });
                await goto(playPath(gameId));
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to join game';
            logger.error('Failed to join game:', err);
        }
    }

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        const joinId = pendingJoinGameId;
        pendingJoinGameId = null;
        if (joinId) void handleJoinGame(joinId);
        else void loadGames();
    }

    function handleNameChange(name: string) {
        playerName = name;
        savePlayerName(name);
    }

    async function handleGameJoin(event: CustomEvent<{ gameId: string }>) {
        await handleJoinGame(event.detail.gameId);
    }

    function handleInstructionsComplete() {
        showInstructionsModal = false;
    }

    async function handleGameCreated(gameConfig: { playerSlots: any[]; settings: any }) {
        const humanPlayer = extractHumanPlayer(gameConfig);

        const result = await GameApiClient.createGame({
            playerName: humanPlayer.name,
            gameType: 'MULTIPLAYER',
            armadaSpeed: gameConfig.settings.armadaSpeed,
            gameDuration: gameConfig.settings.gameDuration,
            playerSlots: gameConfig.playerSlots,
            settings: gameConfig.settings
        });

        const player = result.player || { slotIndex: 0, name: humanPlayer.name };

        saveGameCreator(result.gameId, {
            playerId: player.slotIndex.toString(),
            playerSlotIndex: player.slotIndex,
            playerName: player.name,
            isCreator: true
        });

        await goto(playPath(result.gameId));
    }

    function extractHumanPlayer(gameConfig: any) {
        const humanPlayer = gameConfig.playerSlots.find((slot: any) => slot.type === 'Set');
        if (!humanPlayer) {
            throw new Error('No human player found in game configuration');
        }
        return humanPlayer;
    }
</script>

<div class="page-container">
    <div class="main-content">
        {#if showInstructionsModal}
            <GameInstructionsModal
                tutorialCards={TUTORIAL_CARDS}
                gameTitle="Galactic Conflict™"
                subtitle="A Real-Time Space Strategy Game"
                userName={playerName}
                version={VERSION}
                oncomplete={handleInstructionsComplete}
            />
        {/if}

        {#if currentView === 'home'}
            <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
            <Home
                openGamesCount={games.length}
                onPlayLobby={() => (currentView = 'lobby')}
                onConfigureNewGame={() => (currentView = 'configure')}
                onHowToPlay={() => (showInstructionsModal = true)}
                playWindowSchedule={playWindows}
            />
        {/if}

        {#if currentView === 'lobby'}
            {#if showNameInput}
                <div class="name-screen">
                    <NameInput
                        value={playerName}
                        title="Enter your name to join"
                        buttonText="Continue"
                        autofocus={true}
                        onsubmit={({ name }) => handleNameSubmit(name)}
                    />
                    <button
                        type="button"
                        onclick={() => {
                            pendingJoinGameId = null;
                            showNameInput = false;
                        }}
                    >
                        Cancel
                    </button>
                </div>
            {:else}
                <Lobby
                    gameTitle="Galactic Conflict™"
                    {playerName}
                    showNameInput={false}
                    {games}
                    {loading}
                    {error}
                    useGameCard={true}
                    joinPrompt="join an open game"
                    joinMode="slots"
                    onNameSubmit={handleNameSubmit}
                    onNameChange={handleNameChange}
                    onJoinGame={handleJoinGame}
                    onCreateGame={() => (currentView = 'configure')}
                    onbackHome={() => {
                        currentView = 'home';
                    }}
                    onhowToPlay={() => (showInstructionsModal = true)}
                    playWindowSchedule={playWindows}
                >
                    {#snippet gameCardSlot(game)}
                        <GameCard {game} on:join={handleGameJoin} />
                    {/snippet}
                </Lobby>
            {/if}
        {/if}

        {#if currentView === 'configure'}
            <GameConfiguration
                platformDisplayName={data.user?.displayName ?? null}
                allowExpertDifficulty={!!data.user?.emailVerified}
                on:backHome={() => (currentView = 'home')}
                on:gameCreated={(event: CustomEvent<{ playerSlots: any[]; settings: any }>) =>
                    handleGameCreated(event.detail)}
            />
        {/if}
    </div>

    {#if showAds}
        <aside class="ad-sidebar">
            <AdBanner {adUnitId} adFormat="rectangle" className="desktop-ad" />
        </aside>
        <div class="ad-banner-mobile" class:is-visible={mobileAdVisible}>
            <AdBanner
                {adUnitId}
                adFormat="horizontal"
                className="mobile-ad"
                onVisibilityChange={visible => {
                    mobileAdVisible = visible;
                }}
            />
        </div>
    {/if}
</div>

<style>
    .page-container {
        position: relative;
        min-height: 100vh;
    }

    .main-content {
        width: 100%;
    }

    .ad-sidebar {
        position: fixed;
        right: 1rem;
        top: 50%;
        transform: translateY(-50%);
        z-index: 100;
        display: none;
    }

    .ad-banner-mobile {
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        z-index: 100;
        display: none;
        padding: 0.5rem;
        text-align: center;
        background: rgba(15, 23, 42, 0.95);
        border-top: 1px solid rgba(71, 85, 105, 0.4);
    }

    @media (min-width: 1024px) {
        .ad-sidebar {
            display: block;
        }
    }

    @media (max-width: 1023px) {
        .ad-banner-mobile.is-visible {
            display: block;
        }

        .page-container:has(.ad-banner-mobile.is-visible) .main-content {
            padding-bottom: 6.5rem;
        }
    }
</style>
