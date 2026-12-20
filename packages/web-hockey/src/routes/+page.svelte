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
        useLobbyWebSocket
    } from 'shared-ui';
    import Home from '#lib/components/home/Home.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import { OpenGamesManager, type OpenGame } from '#lib/components/lobby/OpenGamesManager.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { saveGameCreator, loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { logger } from 'multiplayer-framework/shared';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { playWindows } from '#lib/config/playWindows.js';

    type View = 'home' | 'lobby' | 'configure';

    let { data } = $props();

    let currentView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let playerName = $state('');
    let showNameInput = $state(false);
    let gamesManager = $state<OpenGamesManager | undefined>(undefined);
    let games: OpenGame[] = $state([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let pendingCreate: {
        playerSlots: unknown[];
        settings: { tableSize: number; scoreTo: number; puckFriction?: string };
    } | null = null;

    let unsubGames: (() => void) | undefined;
    let unsubLoading: (() => void) | undefined;
    let unsubError: (() => void) | undefined;
    let unsubWsConnected: (() => void) | undefined;

    function destroyGamesManager() {
        unsubGames?.();
        unsubLoading?.();
        unsubError?.();
        unsubWsConnected?.();
        unsubGames = undefined;
        unsubLoading = undefined;
        unsubError = undefined;
        unsubWsConnected = undefined;
        gamesManager?.destroy();
        gamesManager = undefined;
    }

    function initializeGamesManager() {
        destroyGamesManager();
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

    $effect(() => {
        if (currentView === 'lobby' && !showNameInput && gamesManager) {
            gamesManager.loadOpenGames();
        }
    });

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'web-hockey',
        onUpdate: message => {
            gamesManager?.handleLobbyUpdate(message);
        },
        enabled: () => (currentView === 'home' || currentView === 'lobby') && !showNameInput && !!gamesManager,
        onConnectionChange: connected => {
            gamesManager?.wsConnected.set(connected);
        }
    });

    onDestroy(() => {
        destroyGamesManager();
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

    function editName() {
        showNameInput = true;
    }

    function cancelEditName() {
        pendingCreate = null;
        showNameInput = false;
    }

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
    }

    function handleRetry() {
        gamesManager?.loadOpenGames();
    }

    function goHome() {
        currentView = 'home';
    }

    async function handleGameCreated(detail: {
        playerSlots: unknown[];
        settings: { tableSize: number; scoreTo: number; puckFriction?: string };
    }) {
        if (!playerName.trim()) {
            pendingCreate = detail;
            showNameInput = true;
            return;
        }
        try {
            const result = (await GameApiClient.createGame({
                playerName,
                gameType: 'MULTIPLAYER',
                playerSlots: detail.playerSlots,
                settings: detail.settings
            })) as {
                gameId: string;
                player: { slotIndex: number; name: string };
                status: string;
            };

            saveGameCreator(result.gameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name,
                isCreator: true
            });

            await goto(playPath(result.gameId));
        } catch (err) {
            logger.error('Failed to create game', err);
            throw err instanceof Error ? err : new Error('Failed to create game');
        }
    }
</script>

<svelte:head>
    <title>Web Hockey</title>
</svelte:head>

{#if showNameInput}
    <div class="name-entry-screen">
        <NameInput
            initialName={playerName}
            onsubmit={handleNameSubmitFromInput}
            title={playerName ? 'Change Your Callsign' : 'Enter Your Callsign'}
            showBackToGames={!playerName}
            autofocus={true}
        />
        {#if playerName}
            <button type="button" class="link-button" onclick={cancelEditName} data-testid="cancel-name-change">
                Keep “{playerName}”
            </button>
        {/if}
    </div>
{:else}
    <div class="page">
        {#if currentView === 'home'}
            <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
            <p class="callsign-row" data-testid="callsign-row">
                {#if playerName}
                    Playing as <strong>{playerName}</strong>
                    <button type="button" class="link-button" onclick={editName} data-testid="change-name-button">
                        Change
                    </button>
                {:else}
                    Enter a name when you join or create a game.
                {/if}
            </p>
            <Home
                openGamesCount={games.length}
                onPlayLobby={() => (currentView = 'lobby')}
                onConfigureNewGame={() => (currentView = 'configure')}
                onHowToPlay={() => (showInstructionsModal = true)}
                playWindowSchedule={playWindows}
            />
        {:else if currentView === 'configure'}
            <GameConfiguration onBackHome={goHome} onEditName={editName} onGameCreated={handleGameCreated} />
        {:else if currentView === 'lobby'}
            <Lobby
                gameTitle="Web Hockey"
                maxPlayers={WEB_HOCKEY_CONSTANTS.MAX_PLAYERS}
                {playerName}
                showNameInput={false}
                {games}
                {loading}
                {error}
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
                playWindowSchedule={playWindows}
            />
        {/if}

        <footer class="version">v{VERSION}</footer>
    </div>
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Web Hockey"
        userName={playerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
    />
{/if}

<style>
    .name-entry-screen {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: linear-gradient(135deg, var(--bg-lobby-overlay) 0%, var(--bg-lobby) 100%);
    }

    .page {
        min-height: 100vh;
        padding-bottom: 2rem;
    }

    .callsign-row {
        margin: 0 auto 1rem;
        padding: 0 1rem;
        text-align: center;
        font-size: 0.9rem;
        color: var(--text-secondary);
    }

    .link-button {
        background: none;
        border: none;
        padding: 0.25rem 0.5rem;
        color: var(--game-accent-soft, var(--game-accent));
        font: inherit;
        text-decoration: underline;
        cursor: pointer;
        touch-action: manipulation;
    }

    .link-button:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
        border-radius: 4px;
    }

    .version {
        text-align: center;
        color: var(--text-tertiary);
        font-size: 0.75rem;
        margin-top: 2rem;
    }
</style>
