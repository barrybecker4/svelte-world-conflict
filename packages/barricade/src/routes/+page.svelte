<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        Lobby,
        useLobbyWebSocket,
        Home,
        NameInput,
        PlatformAuthChip,
        resolveLobbyPlayerName,
        shouldOpenLobbyView,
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

    type View = 'home' | 'lobby' | 'configure';

    let view = $state<View>('home');
    let showNameInput = $state(false);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | null>(null);
    let games = $state<OpenGameDisplay[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let configureBusy = $state(false);
    let showInstructionsModal = $state(false);
    let pendingCreate: { seats: CreateGameSeat[]; turnSeconds: number } | null = null;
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
        }
        initGamesManager();
        if (shouldOpenLobbyView()) view = 'lobby';
    });

    onDestroy(() => {
        unsub.forEach(f => f());
        gamesManager?.destroy();
    });

    function handleNameSubmit(name: string) {
        playerName = name.trim();
        storage.savePlayerName(name);
        showNameInput = false;
        initGamesManager();
        const pending = pendingCreate;
        pendingCreate = null;
        if (pending) void handleConfiguredCreate(pending.seats, pending.turnSeconds);
    }

    function cancelNameRequest() {
        pendingCreate = null;
        showNameInput = false;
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
        error = null;
        view = 'configure';
    }

    async function handleConfiguredCreate(seats: CreateGameSeat[], turnSeconds: number) {
        if (!playerName.trim()) {
            pendingCreate = { seats, turnSeconds };
            showNameInput = true;
            return;
        }
        configureBusy = true;
        error = null;
        try {
            const result = await GameApiClient.createGame(seats, turnSeconds);
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            await goto(playPath(result.gameId));
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to create game';
        } finally {
            configureBusy = false;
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

{#if showNameInput}
    <div class="name-screen">
        <NameInput
            value={playerName}
            title="Enter your name"
            buttonText="Continue"
            autofocus={true}
            onsubmit={({ name }) => handleNameSubmit(name)}
        />
        <button type="button" class="cancel-name" onclick={cancelNameRequest}>Cancel</button>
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
            showNameInput={false}
            {games}
            {loading}
            {error}
            {wsConnected}
            joinMode="slots"
            {slotLabel}
            gamesManager={gamesManager ?? undefined}
            onCreateGame={goToConfigure}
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
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
        padding: 1rem;
    }
    .cancel-name {
        background: none;
        border: none;
        color: var(--text-secondary, #94a3b8);
        text-decoration: underline;
        cursor: pointer;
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
