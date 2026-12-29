<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        Lobby,
        useLobbyWebSocket,
        Home,
        GameInstructionsModal,
        NameInput,
        PlatformAuthChip,
        resolveLobbyPlayerName,
        shouldOpenLobbyView
    } from 'shared-ui';

    let { data } = $props();
    import { Button } from 'shared-ui';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient, type CreateGameSeat } from '#lib/GameApiClient.js';
    import { applyCreatorNameToSeats } from '#lib/game/createGameSeats.js';
    import GameConfiguration from '#lib/components/GameConfiguration.svelte';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

    const storage = createClientStorage({ prefix: 'csc_' });

    const slotLabel = (idx: number) => (idx === 0 ? 'White' : 'Black');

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
    let showInstructions = $state(false);
    let showStats = $state(false);
    let pendingCreate: CreateGameSeat[] | null = null;

    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'capablanca-shogi',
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
        if (pending) void handleConfiguredCreate(pending);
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

    async function handleConfiguredCreate(seats: CreateGameSeat[]) {
        if (!playerName.trim()) {
            pendingCreate = seats;
            showNameInput = true;
            return;
        }
        configureBusy = true;
        error = null;
        try {
            const result = await GameApiClient.createGame(applyCreatorNameToSeats(seats, playerName));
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

{#if showInstructions}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Capablanca Shogi Chess"
        userName={playerName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructions = false)}
        onclose={() => (showInstructions = false)}
    />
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
            gameTitle="Capablanca Shogi Chess"
            tagline="Drop captured pieces anywhere. Capture the King to win."
            titleGradient={['#d4a853', '#7c9f6e']}
            backgroundImageSrc="/images/capablanca-home-bg.png"
            openGamesCount={games.length}
            onPlayLobby={goToLobby}
            onConfigureNewGame={goToConfigure}
            onHowToPlay={() => (showInstructions = true)}
        >
            {#snippet statsButton()}
                <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
            {/snippet}
            {#snippet statsModal()}
                <HistoricalStatsModal bind:isOpen={showStats} />
            {/snippet}
        </Home>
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
            <h1>Capablanca Shogi Chess</h1>
            <Button variant="primary" onclick={goToConfigure}>Create Game</Button>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <Lobby
            gameTitle="Capablanca Shogi Chess"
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
        />
    </div>
{/if}

<style>
    .name-screen {
        position: relative;
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        gap: 0.75rem;
        background-image:
            linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(15, 23, 42, 0.5)), url('/images/capablanca-home-bg.png');
        background-size: cover;
        background-position: center;
    }

    .cancel-name {
        background: none;
        border: none;
        color: #94a3b8;
        text-decoration: underline;
        cursor: pointer;
    }

    .home-wrap {
        position: relative;
        min-height: 100dvh;
    }

    .lobby-page {
        min-height: 100vh;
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
        font-size: 1.4rem;
    }

    .page-err {
        color: #fca5a5;
        margin: 0.5rem 1rem;
        font-size: 0.9rem;
    }
</style>
