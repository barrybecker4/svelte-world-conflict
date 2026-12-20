<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        AdBanner,
        GameInstructionsModal,
        Lobby,
        PlatformAuthChip,
        resolveLobbyPlayerName,
        shouldOpenLobbyView,
        useLobbyWebSocket
    } from 'shared-ui';
    import Home from '#lib/components/home/Home.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import { useAudio } from '#lib/client/audio/useAudio.js';
    import { audioSystem } from '#lib/client/audio/AudioSystem.js';
    import { SOUNDS } from '#lib/client/audio/sounds.js';
    import { saveGameCreator, loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { logger } from 'multiplayer-framework/shared';
    import { OpenGamesManager, type OpenGame } from '#lib/components/lobby/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

    let { data } = $props();

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');
    let showNameInput = $state(false);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | undefined>(undefined);
    let games: OpenGame[] = $state([]);
    let loading = $state(true);
    let error: string | null = $state(null);
    let wsConnected = $state(false);
    let shouldRender = true;

    let unsubGames: () => void;
    let unsubLoading: () => void;
    let unsubError: () => void;
    let unsubWsConnected: () => void;

    // Ad configuration - use environment variable or default
    const adUnitId = import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '';
    const showMobileAds = $derived(adUnitId && currentView === 'lobby');
    let mobileAdVisible = $state(false);

    const { initializeAudio } = useAudio();

    function initializeGamesManager() {
        if (gamesManager) return;
        gamesManager = new OpenGamesManager();
        void gamesManager.loadOpenGames();

        unsubGames = gamesManager.games.subscribe(value => (games = value));
        unsubLoading = gamesManager.loading.subscribe(value => (loading = value));
        unsubError = gamesManager.error.subscribe(value => (error = value));
        unsubWsConnected = gamesManager.wsConnected.subscribe(value => (wsConnected = value));
    }

    onMount(async () => {
        await initializeAudio();
        const resolved = resolveLobbyPlayerName(loadPlayerName(), data.user?.displayName);
        if (resolved.playerName) {
            playerName = resolved.playerName;
            userName = resolved.playerName;
            showNameInput = false;
            if (resolved.prefilledFromPlatform || resolved.nameConfirmed) {
                savePlayerName(resolved.playerName);
            }
        }
        initializeGamesManager();
        if (shouldOpenLobbyView()) currentView = 'lobby';
    });

    // Load games when entering lobby (HTTP fallback when WebSocket fails or is slow)
    $effect(() => {
        if (currentView === 'lobby' && !showNameInput && gamesManager) {
            gamesManager.loadOpenGames();
        }
    });

    // Use WebSocket for real-time lobby updates (home + lobby). Do not gate on
    // gamesManager — it is created in onMount after this composable's onMount runs.
    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'world-conflict',
        onUpdate: message => {
            if (!gamesManager) {
                initializeGamesManager();
            }
            gamesManager?.handleLobbyUpdate(message);
        },
        enabled: () => currentView === 'home' || currentView === 'lobby',
        onConnectionChange: connected => {
            if (!gamesManager) {
                initializeGamesManager();
            }
            gamesManager?.wsConnected.set(connected);
        }
    });

    onDestroy(() => {
        logger.debug('Lobby component being destroyed, cleaning up...');
        unsubGames?.();
        unsubLoading?.();
        unsubError?.();
        unsubWsConnected?.();
        gamesManager?.destroy();
    });

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        initializeGamesManager();
    }

    function handleNameChange(name: string) {
        playerName = name;
        savePlayerName(name);
    }

    function handleRetry() {
        gamesManager?.loadOpenGames();
    }

    function openHowToPlay() {
        userName = loadPlayerName();
        showInstructionsModal = true;
    }

    function handleInstructionsComplete() {
        showInstructionsModal = false;
    }

    async function handleCreateGame(gameConfig: any) {
        const humanPlayer = extractHumanPlayer(gameConfig);
        const creatorName = gameConfig.playerName?.trim() || humanPlayer.name?.trim() || playerName?.trim();
        if (!creatorName) {
            throw new Error('Player name is required');
        }

        const result = await GameApiClient.createGame({
            playerName: creatorName,
            gameType: 'MULTIPLAYER',
            mapSize: gameConfig.settings.mapSize,
            aiDifficulty: gameConfig.settings.aiDifficulty,
            maxTurns: gameConfig.settings.maxTurns,
            timeLimit: gameConfig.settings.timeLimit,
            playerSlots: gameConfig.playerSlots,
            selectedMapRegions: gameConfig.selectedMapRegions,
            selectedMapState: gameConfig.selectedMapState,
            settings: gameConfig.settings
        });

        const player = result.player || { slotIndex: 0, name: humanPlayer.name };

        await audioSystem.playSound(SOUNDS.GAME_CREATED);

        saveGameCreator(result.gameId, {
            playerId: player.slotIndex.toString(),
            playerSlotIndex: player.slotIndex,
            playerName: player.name,
            isCreator: true
        });

        // Navigate to game - will show WaitingRoom for PENDING games, WorldConflictGame for ACTIVE games
        await goto(playPath(result.gameId));
    }

    function extractHumanPlayer(gameConfig: any) {
        const humanPlayer = gameConfig.playerSlots.find((slot: any) => slot.type === 'Set');
        if (!humanPlayer) {
            throw new Error('No human player found in game configuration');
        }
        return humanPlayer;
    }

    function goHome() {
        currentView = 'home';
    }
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="World Conflict™"
        {userName}
        version={VERSION}
        creditsLink="https://github.com/barrybecker4/world-conflict/wiki/World-Conflict"
        oncomplete={handleInstructionsComplete}
    />
{/if}

<div class="page-container">
    <div class="main-content">
        {#if currentView === 'home'}
            <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
            <Home
                openGamesCount={games.length}
                onPlayLobby={() => (currentView = 'lobby')}
                onConfigureNewGame={() => (currentView = 'configure')}
                onHowToPlay={openHowToPlay}
            />
        {/if}

        {#if currentView === 'lobby' && shouldRender}
            <Lobby
                gameTitle="World Conflict™"
                maxPlayers={4}
                {playerName}
                showNameInput={false}
                {games}
                {loading}
                {error}
                {wsConnected}
                {gamesManager}
                joinMode="slots"
                onCreateGame={() => (currentView = 'configure')}
                onNameSubmit={handleNameSubmit}
                onNameChange={handleNameChange}
                onRetry={handleRetry}
                onbackHome={goHome}
                onhowToPlay={openHowToPlay}
            />
        {/if}

        {#if currentView === 'configure'}
            <GameConfiguration on:backHome={goHome} onCreateGame={handleCreateGame} />
        {/if}
    </div>

    {#if showMobileAds}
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

    @media (max-width: 1023px) {
        .ad-banner-mobile.is-visible {
            display: block;
        }

        .page-container:has(.ad-banner-mobile.is-visible) .main-content {
            padding-bottom: 6.5rem;
        }
    }
</style>
