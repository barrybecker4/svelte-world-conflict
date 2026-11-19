<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { Lobby, useLobbyWebSocket, Home, GameInstructionsModal, BackToGamesLink, PlatformAuthChip, resolveLobbyPlayerName } from 'shared-ui';

    let { data } = $props();
    import { Button } from 'shared-ui';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient, type CreateGameSeat } from '#lib/GameApiClient.js';
    import GameConfiguration from '#lib/components/GameConfiguration.svelte';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

    const storage = createClientStorage({ prefix: 'csc_' });

    const slotLabel = (idx: number) => (idx === 0 ? 'White' : 'Black');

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
    let showInstructions = $state(false);
    let showStats = $state(false);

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
            error = 'Enter your name first.';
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

{#if view === 'name'}
    <div class="name-screen">
        <BackToGamesLink variant="overlay" />
        <h1 class="title">Capablanca<br />Shogi Chess</h1>
        <p class="tagline">Shogi drops on a 10×8 Capablanca board</p>
        <form
            class="name-form"
            onsubmit={e => {
                e.preventDefault();
                const input = (e.currentTarget.elements as HTMLFormControlsCollection).namedItem(
                    'name'
                ) as HTMLInputElement | null;
                if (input?.value?.trim()) handleNameSubmit(input.value.trim());
            }}
        >
            <input type="text" name="name" placeholder="Your name..." bind:value={playerName} autocomplete="nickname" />
            <Button variant="primary" type="submit">Continue</Button>
        </form>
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
            gameTitle="Capablanca Shogi Chess"
            tagline="Drop captured pieces anywhere. Capture the King to win."
            titleGradient={['#d4a853', '#7c9f6e']}
            backgroundImageSrc="/images/capablanca-home-bg.png"
            openGamesCount={games.length}
            onPlayLobby={goToLobby}
            onConfigureNewGame={goToConfigure}
            onHowToPlay={() => (showInstructions = true)}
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
            <h1>Capablanca Shogi Chess</h1>
            <Button variant="primary" onclick={goToConfigure}>Create Game</Button>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <Lobby
            gameTitle="Capablanca Shogi Chess"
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

    .home-wrap {
        position: relative;
        min-height: 100dvh;
    }

    .title {
        margin: 0;
        font-size: clamp(1.8rem, 6vw, 2.8rem);
        text-align: center;
        font-weight: 800;
        background: linear-gradient(135deg, #d4a853, #7c9f6e);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        line-height: 1.15;
    }

    .tagline {
        margin: 0;
        color: #94a3b8;
        font-size: 0.95rem;
        text-align: center;
    }

    .name-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: 100%;
        max-width: 280px;
        margin-top: 0.5rem;
    }

    .name-form input {
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #374151;
        background: #1f2937;
        color: #f3f4f6;
        font-size: 1rem;
    }

    .name-form input:focus {
        outline: 2px solid #d4a853;
        outline-offset: 0;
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
