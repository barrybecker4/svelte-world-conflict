<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        Lobby,
        useLobbyWebSocket,
        Home,
        NameGateScreen,
        PlatformAuthChip,
        resolveLobbyPlayerName,
        Button,
        GameInstructionsModal
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient, type CreateGameSeat } from '#lib/GameApiClient.js';
    import GameConfiguration from '#lib/components/GameConfiguration.svelte';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_INSTRUCTIONS_SUBTITLE,
        GAME_TITLE,
        HOME_BACKGROUND_GRADIENT,
        HOME_BACKGROUND_IMAGE
    } from '#lib/config/gameBranding.js';
    import { PLAYER_COLORS } from '#lib/game/constants.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import LegalFooter from '#lib/components/shared/LegalFooter.svelte';

    let { data } = $props();

    const storage = createClientStorage({ prefix: 'bar_' });
    const slotLabel = (slotIndex: number) => (slotIndex === 0 ? 'Amber' : 'Cyan');

    type View = 'name' | 'home' | 'lobby' | 'configure';

    let view = $state<View>('name');
    let showNameInput = $state(true);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | null>(null);
    let games = $state<OpenGameDisplay[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let configureBusy = $state(false);
    let showInstructionsModal = $state(false);
    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: GAME_IDENTIFIER,
        onUpdate: message => {
            if (!gamesManager) initGamesManager();
            gamesManager?.handleLobbyUpdate(message);
        },
        enabled: () => view === 'home' || view === 'lobby',
        onConnectionChange: connected => {
            if (!gamesManager) initGamesManager();
            if (gamesManager) gamesManager.wsConnected.set(connected);
        }
    });

    $effect(() => {
        if (view === 'lobby' && gamesManager) gamesManager.loadOpenGames();
    });

    function initGamesManager() {
        if (gamesManager) return;
        gamesManager = new OpenGamesManager();
        unsub = [
            gamesManager.games.subscribe(v => (games = v)),
            gamesManager.loading.subscribe(v => (loading = v)),
            gamesManager.error.subscribe(v => (error = v)),
            gamesManager.wsConnected.subscribe(v => (wsConnected = v))
        ];
        gamesManager.loadOpenGames();
    }

    onMount(() => {
        const resolved = resolveLobbyPlayerName(storage.loadPlayerName(), data.user?.displayName);
        if (resolved.playerName) {
            playerName = resolved.playerName;
            showNameInput = false;
            if (resolved.prefilledFromPlatform || resolved.nameConfirmed) {
                storage.savePlayerName(resolved.playerName);
            }
            view = 'home';
            initGamesManager();
        }
    });

    onDestroy(() => {
        unsub.forEach(f => f());
        gamesManager?.destroy();
    });

    function handleNameSubmit(name: string) {
        playerName = name.trim();
        storage.savePlayerName(name);
        showNameInput = false;
        view = 'home';
        initGamesManager();
    }

    function handleNameChange(name: string) {
        playerName = name;
        storage.savePlayerName(name);
    }

    function goToLobby() {
        view = 'lobby';
        initGamesManager();
    }

    function goToConfigure() {
        if (!playerName.trim()) {
            error = 'Enter your name on the home screen first.';
            return;
        }
        error = null;
        view = 'configure';
    }

    async function handleConfiguredCreate(seats: CreateGameSeat[], turnSeconds: number) {
        if (!playerName.trim()) return;
        configureBusy = true;
        error = null;
        try {
            const result = await GameApiClient.createGame(seats, turnSeconds);
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to create game';
        } finally {
            configureBusy = false;
        }
    }

    async function handleJoinByGameId(gameId: string) {
        if (!playerName.trim() || !gameId.trim()) return;
        error = null;
        try {
            const result = await GameApiClient.joinGame(gameId.trim(), playerName);
            storage.saveGameCreator(gameId.trim(), {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${gameId.trim()}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to join game';
        }
    }
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        userName={playerName.trim() || undefined}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}

{#if view === 'name'}
    <div
        class="name-screen"
        style="background-image: {HOME_BACKGROUND_GRADIENT}, url('{HOME_BACKGROUND_IMAGE}');"
    >
        <NameGateScreen gameTitle={GAME_TITLE} bind:playerName onsubmit={handleNameSubmit}>
            {#snippet footer()}
                <LegalFooter compact />
            {/snippet}
        </NameGateScreen>
    </div>
{:else if view === 'home'}
    <div class="home-wrap">
        <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
        {#if error}
            <p class="page-err">{error}</p>
        {/if}
        <Home
            gameTitle={GAME_TITLE}
            tagline={GAME_HOME_TAGLINE}
            titleGradient={[...PLAYER_COLORS]}
            backgroundImageSrc={HOME_BACKGROUND_IMAGE}
            backgroundGradient={HOME_BACKGROUND_GRADIENT}
            openGamesCount={games.length}
            onPlayLobby={goToLobby}
            onConfigureNewGame={goToConfigure}
            onHowToPlay={() => (showInstructionsModal = true)}
            onJoin={handleJoinByGameId}
        />
        <div class="home-legal">
            <LegalFooter compact />
        </div>
    </div>
{:else if view === 'configure'}
    <GameConfiguration
        {playerName}
        busy={configureBusy}
        {error}
        onBack={() => {
            error = null;
            view = 'home';
        }}
        onCreate={handleConfiguredCreate}
    />
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>{GAME_TITLE} lobby</h1>
            <Button variant="primary" onclick={goToConfigure}>Create Game</Button>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <Lobby
            gameTitle={GAME_TITLE}
            maxPlayers={2}
            {playerName}
            {showNameInput}
            {games}
            {loading}
            {error}
            {wsConnected}
            {slotLabel}
            gamesManager={gamesManager ?? undefined}
            onNameSubmit={handleNameSubmit}
            onNameChange={handleNameChange}
            onRetry={() => gamesManager?.loadOpenGames()}
            onbackHome={() => (view = 'home')}
            onhowToPlay={() => (showInstructionsModal = true)}
        />
    </div>
{/if}

<style>
    .name-screen {
        flex: 1 0 auto;
        min-height: 100%;
        display: flex;
        flex-direction: column;
        background-size: cover;
        background-position: center;
    }
    .name-screen :global(.name-gate) {
        flex: 1 0 auto;
        min-height: 100%;
    }
    .home-wrap {
        position: relative;
        flex: 1 0 auto;
        min-height: 100%;
        display: flex;
        flex-direction: column;
    }
    .home-wrap :global(.home-bg) {
        flex: 1 0 auto;
        min-height: auto;
    }
    .home-legal {
        display: flex;
        justify-content: center;
        padding: 0 1rem 1.5rem;
    }
    .home-legal :global(.legal-footer) {
        margin-top: 0;
    }
    .lobby-page {
        flex: 1 0 auto;
        min-height: 100%;
        box-sizing: border-box;
        padding: 1rem;
    }
    .lobby-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 1rem;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .lobby-header h1 {
        margin: 0;
        font-size: 1.5rem;
    }
    .page-err {
        color: #fca5a5;
        margin: 0.5rem 1rem;
        font-size: 0.9rem;
    }
</style>
