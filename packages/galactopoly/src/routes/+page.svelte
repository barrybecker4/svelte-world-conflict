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

    let { data } = $props();
    import Home from '#lib/components/home/Home.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import { saveGameCreator, loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
    import { stashOpeningPresentation } from '#lib/client/stores/pendingOpeningPresentation.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { OpenGamesManager, type OpenGame } from '#lib/components/lobby/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { VERSION } from '#lib/version.js';
    import { logger } from 'multiplayer-framework/shared';
    import { playWindows } from '#lib/config/playWindows.js';

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let previousView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');
    let showNameInput = $state(false);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | undefined>(undefined);
    let games: OpenGame[] = $state([]);
    let loading = $state(true);
    let error: string | null = $state(null);
    let wsConnected = $state(false);

    let unsubGames: () => void;
    let unsubLoading: () => void;
    let unsubError: () => void;
    let unsubWsConnected: () => void;

    const adUnitId = import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '';
    const showAds = $derived(adUnitId && (currentView === 'lobby' || currentView === 'configure'));
    let mobileAdVisible = $state(false);

    function initializeGamesManager() {
        if (gamesManager) return;
        const manager = new OpenGamesManager();
        void manager.loadOpenGames();
        gamesManager = manager;

        unsubGames = manager.games.subscribe(value => (games = value));
        unsubLoading = manager.loading.subscribe(value => (loading = value));
        unsubError = manager.error.subscribe(value => (error = value));
        unsubWsConnected = manager.wsConnected.subscribe(value => (wsConnected = value));
    }

    onMount(() => {
        const resolved = resolveLobbyPlayerName(loadPlayerName(), data.user?.displayName);
        userName = resolved.playerName || '';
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

    // Use WebSocket for real-time lobby updates (home + lobby). Do not gate on
    // gamesManager — that is created in onMount after this composable's onMount
    // runs, which would delay or miss the first connect.
    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'galactopoly',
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

    // HTTP fallback: refetch when entering lobby and poll while waiting (WebSocket pushes can be missed)
    $effect(() => {
        if (currentView !== 'lobby' || showNameInput || !gamesManager) {
            return;
        }

        const manager = gamesManager;
        void manager.loadOpenGames();

        const intervalId = setInterval(() => {
            void manager.loadOpenGames();
        }, 10000);

        const onVisibilityChange = () => {
            if (typeof document !== 'undefined' && !document.hidden) {
                void manager.loadOpenGames();
            }
        };

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibilityChange);
        }

        return () => {
            clearInterval(intervalId);
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', onVisibilityChange);
            }
        };
    });

    onDestroy(() => {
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

    async function handleGameCreated(event: CustomEvent) {
        try {
            const gameConfig = event.detail;
            const humanPlayer = extractHumanPlayer(gameConfig);

            const result = await GameApiClient.createGame({
                playerName: humanPlayer.name,
                playerSlots: gameConfig.playerSlots,
                settings: gameConfig.settings
            });

            const player = result.player || { slotIndex: 0, name: humanPlayer.name };

            saveGameCreator(result.gameId, {
                playerId: player.slotIndex.toString(),
                playerSlotIndex: player.slotIndex,
                playerName: player.name
            });

            stashOpeningPresentation(result.gameId, result.presentation);

            await goto(playPath(result.gameId));
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            logger.error('Failed to create game:', err);
            // Minimal user-facing feedback (avoids silent infinite spinner)
            alert(`Failed to create game: ${message}`);
        }
    }

    function extractHumanPlayer(gameConfig: any) {
        const humanPlayer = gameConfig.playerSlots.find((slot: any) => slot.type === 'Set');
        if (!humanPlayer) {
            throw new Error('No human player found in game configuration');
        }
        return humanPlayer;
    }

    function handleLobbyClose() {
        setView('configure');
    }

    function handleConfigurationClose() {
        currentView = previousView === 'configure' ? 'home' : previousView;
    }
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Galactopoly™"
        {userName}
        version={VERSION}
        oncomplete={handleInstructionsComplete}
    />
{/if}

<div class="page-container">
    <div class="main-content">
        {#if currentView === 'home'}
            <div class="home-wrap">
                <PlatformAuthChip
                    user={data.user}
                    signInUrl={data.signInUrl}
                    accountProfileUrl={data.accountProfileUrl}
                />
                <Home
                    openGamesCount={games.length}
                    onPlayLobby={() => setView('lobby')}
                    onConfigureNewGame={() => setView('configure')}
                    onHowToPlay={openHowToPlay}
                    playWindowSchedule={playWindows}
                />
            </div>
        {/if}

        {#if currentView === 'lobby'}
            <Lobby
                gameTitle="Galactopoly™"
                maxPlayers={6}
                {playerName}
                showNameInput={false}
                {games}
                {loading}
                {error}
                {wsConnected}
                {gamesManager}
                joinMode="slots"
                onCreateGame={() => setView('configure')}
                onNameSubmit={handleNameSubmit}
                onNameChange={handleNameChange}
                onRetry={handleRetry}
                onbackHome={() => setView('home')}
                onhowToPlay={openHowToPlay}
                playWindowSchedule={playWindows}
            />
        {/if}

        {#if currentView === 'configure'}
            <GameConfiguration on:close={handleConfigurationClose} on:gameCreated={handleGameCreated} />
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

    .home-wrap {
        position: relative;
        min-height: 100dvh;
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
