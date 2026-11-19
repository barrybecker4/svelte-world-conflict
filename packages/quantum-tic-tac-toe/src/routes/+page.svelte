<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { Lobby, useLobbyWebSocket, Home, GameInstructionsModal, NameGateScreen, PlatformAuthChip, resolveLobbyPlayerName } from 'shared-ui';

    let { data } = $props();
    import { Button } from 'shared-ui';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient, type CreateGameSeat } from '#lib/GameApiClient.js';
    import GameConfiguration from '#lib/components/GameConfiguration.svelte';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';

    const storage = createClientStorage({ prefix: 'qttt_' });

    const slotLabel = (slotIndex: number) => (slotIndex === 0 ? 'X' : 'O');

    type View = 'name' | 'home' | 'lobby' | 'configure';

    let view = $state<View>('name');
    let showNameInput = $state(true);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | null>(null);
    let games = $state<OpenGameDisplay[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let showInstructionsModal = $state(false);
    let showStats = $state(false);
    let configureBusy = $state(false);

    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'quantum-tic-tac-toe',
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
        if (view === 'lobby' && gamesManager) {
            gamesManager.loadOpenGames();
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

    async function handleConfiguredCreate(seats: CreateGameSeat[]) {
        if (!playerName.trim()) return;
        configureBusy = true;
        error = null;
        try {
            const result = await GameApiClient.createGame(seats);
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
        gameTitle="Quantum tic-tac-toe"
        subtitle="Linked pairs and loop resolutions"
        userName={playerName || undefined}
        version={VERSION}
        assetBase={base}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

{#if view === 'name'}
    <div class="name-screen">
        <NameGateScreen
            gameTitle="Quantum tic-tac-toe"
            bind:playerName
            onsubmit={handleNameSubmit}
        />
    </div>
{:else if view === 'home'}
    <div class="home-wrap">
        <PlatformAuthChip
            user={data.user}
            signInUrl={data.signInUrl}
            accountProfileUrl={data.accountProfileUrl}
        />
        {#if error}
            <p class="page-err">{error}</p>
        {/if}
        <Home
            gameTitle="Quantum tic-tac-toe"
            tagline="Try this if you think regular tic-Tac-Toe is too easy"
            titleGradient={['#a78bfa', '#38bdf8']}
            openGamesCount={games.length}
            onPlayLobby={goToLobby}
            onConfigureNewGame={goToConfigure}
            onHowToPlay={() => (showInstructionsModal = true)}
            onJoin={handleJoinByGameId}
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
            <h1>Quantum tic-tac-toe lobby</h1>
            <Button variant="primary" onclick={goToConfigure}>Create Game</Button>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <Lobby
            gameTitle="Quantum tic-tac-toe"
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
        />
    </div>
{/if}

<style>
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
        font-size: 1.5rem;
    }
    .page-err {
        color: #fca5a5;
        margin: 0.5rem 1rem;
        font-size: 0.9rem;
    }
</style>
