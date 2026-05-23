<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        Lobby,
        useLobbyWebSocket,
        Home,
        GameInstructionsModal,
        Button,
        OpenGameRow,
        HostSignInPrompt
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { OpenGamesManager, type OpenGameDisplay } from '$lib/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import JoinGameDialog from '$lib/components/lobby/JoinGameDialog.svelte';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';
    import type { PlayerSetup } from '$lib/game/types';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_INSTRUCTIONS_SUBTITLE,
        GAME_TAGLINE,
        GAME_TITLE
    } from '$lib/gameBranding';

    const storage = createClientStorage({ prefix: 'dnd_' });

    let { data } = $props();

    type View = 'name' | 'home' | 'lobby';

    function goConfigureNewGame() {
        if (!data.user?.emailVerified) {
            void goto('/login?next=/configure');
            return;
        }
        if (!data.isEntitled) {
            void goto('/account');
            return;
        }
        void goto('/configure');
    }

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
    let showJoinDialog = $state(false);
    let pendingJoinGameId = $state<string | null>(null);
    let pendingJoinSlotIndex = $state<number | null>(null);

    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: GAME_IDENTIFIER,
        onUpdate: () => gamesManager?.loadOpenGames(),
        enabled: () => view === 'lobby' && !!gamesManager,
        onConnectionChange: (connected) => {
            if (gamesManager) gamesManager.wsConnected.set(connected);
        }
    });

    function initGamesManager() {
        if (gamesManager) return;
        gamesManager = new OpenGamesManager();
        gamesManager.onJoinRequested = (gameId, slotIndex) => {
            pendingJoinGameId = gameId;
            pendingJoinSlotIndex = slotIndex;
            showJoinDialog = true;
        };
        unsub = [
            gamesManager.games.subscribe((v) => (games = v)),
            gamesManager.loading.subscribe((v) => (loading = v)),
            gamesManager.error.subscribe((v) => (error = v)),
            gamesManager.wsConnected.subscribe((v) => (wsConnected = v))
        ];
        gamesManager.loadOpenGames();
    }

    onMount(() => {
        const name = storage.loadPlayerName();
        if (name?.trim()) {
            playerName = name.trim();
            showNameInput = false;
            view = 'home';
        }
    });

    onDestroy(() => {
        unsub.forEach((f) => f());
        gamesManager?.destroy();
    });

    function handleNameSubmit(name: string) {
        playerName = name.trim();
        storage.savePlayerName(name);
        showNameInput = false;
        view = 'home';
    }

    function handleNameChange(name: string) {
        playerName = name;
        storage.savePlayerName(name);
    }

    function goToLobby() {
        view = 'lobby';
        initGamesManager();
    }

    async function handleJoinByGameId(gameId: string) {
        if (!playerName.trim() || !gameId.trim()) return;
        error = null;
        try {
            const game = await GameApiClient.getGameState(gameId.trim());
            if (game.status !== 'PENDING') {
                if (game.status === 'ACTIVE' || game.status === 'PAUSED') {
                    await goto(`/game/${gameId.trim()}`);
                    return;
                }
                throw new Error('Game is not accepting new players');
            }
            const slot = game.players.findIndex((p) => !p.name.trim());
            if (slot < 0) throw new Error('Game is full');
            pendingJoinGameId = gameId.trim();
            pendingJoinSlotIndex = slot;
            showJoinDialog = true;
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to join game';
        }
    }

    function clearPendingJoin() {
        showJoinDialog = false;
        pendingJoinGameId = null;
        pendingJoinSlotIndex = null;
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId || pendingJoinSlotIndex === null) return;
        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex;
        clearPendingJoin();
        error = null;
        const accountName = playerName.trim();
        if (!accountName) {
            error = 'Enter your name first';
            return;
        }
        try {
            const claimId = crypto.randomUUID();
            const result = await GameApiClient.joinGame(gameId, accountName, playerSetup, slotIndex, claimId);
            storage.saveGameCreator(gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: playerSetup.characterName,
                claimId: result.claimId
            });
            await goto(`/game/${gameId}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to join game';
        }
    }

</script>

<JoinGameDialog
    isOpen={showJoinDialog}
    {playerName}
    onsubmit={handleJoinDialogSubmit}
    onclose={clearPendingJoin}
/>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        userName={playerName || undefined}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}

{#if view === 'name'}
    <div class="home-screen-bg">
        <div class="name-screen">
            <h1>{GAME_TITLE}</h1>
            <p class="tagline">{GAME_TAGLINE}</p>
            <form
                class="name-form"
                onsubmit={(e) => {
                    e.preventDefault();
                    const input = (e.currentTarget.elements as HTMLFormControlsCollection).namedItem('name') as
                        | HTMLInputElement
                        | undefined;
                    if (input?.value?.trim()) handleNameSubmit(input.value.trim());
                }}
            >
                <input type="text" name="name" placeholder="Your name…" bind:value={playerName} />
                <Button variant="primary" type="submit">Continue</Button>
            </form>
        </div>
    </div>
{:else if view === 'home'}
    <Home
        gameTitle={GAME_TITLE}
        tagline={GAME_HOME_TAGLINE}
        titleGradient={['#fbbf24', '#b45309']}
        backgroundImageSrc="/images/home-bg.png"
        backgroundGradient="linear-gradient(145deg, rgba(12, 10, 9, 0.53), rgba(28, 25, 23, 0.41))"
        onPlayLobby={goToLobby}
        onConfigureNewGame={goConfigureNewGame}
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
    {#if !data.user?.emailVerified}
        <div class="home-auth-prompt">
            <HostSignInPrompt loginPath="/login?next=/configure" />
        </div>
    {:else if data.user}
        <p class="home-auth-status">
            Signed in as {data.user.email}.
            <a href="/account">Account</a>
        </p>
    {/if}
    {#if error}
        <p class="home-err">{error}</p>
    {/if}
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>Open adventures</h1>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <div class="lobby-actions">
            <Button variant="primary" onclick={goConfigureNewGame}>Configure new game</Button>
        </div>
        <Lobby
            gameTitle={GAME_TITLE}
            maxPlayers={6}
            {playerName}
            {showNameInput}
            {games}
            {loading}
            {error}
            {wsConnected}
            gamesManager={gamesManager ?? undefined}
            onNameSubmit={handleNameSubmit}
            onNameChange={handleNameChange}
            onRetry={() => gamesManager?.loadOpenGames()}
            onbackHome={() => (view = 'home')}
            onhowToPlay={() => (showInstructionsModal = true)}
            slotLabel={() => 'Adventurer'}
            useGameCard={true}
            gameCardSlot={gameCard}
        />
    </div>
{/if}

{#snippet gameCard(game)}
    {@const g = game as OpenGameDisplay}
    <div class="dnd-lobby-game">
        {#if g.scenarioTitle}
            <p class="scenario-line">{g.scenarioTitle}</p>
        {/if}
        {#if gamesManager}
            <OpenGameRow game={g} {gamesManager} maxPlayers={6} slotLabel={() => 'Adventurer'} />
        {/if}
    </div>
{/snippet}

<style>
    .home-screen-bg {
        min-height: 100vh;
        background-image:
            linear-gradient(145deg, rgba(12, 10, 9, 0.53), rgba(28, 25, 23, 0.41)),
            url('/images/home-bg.png');
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    }
    .name-screen {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        color: #f5f5f4;
    }
    .name-screen h1 {
        margin: 0 0 0.35rem;
        font-size: 1.75rem;
        color: #fde68a;
    }
    .tagline {
        margin: 0 0 1rem;
        font-size: 0.9rem;
        color: #a8a29e;
    }
    .name-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: 100%;
        max-width: 280px;
    }
    .name-form input {
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #57534e;
        background: #292524;
        color: #fafaf9;
    }
    .home-err {
        text-align: center;
        color: #f87171;
        font-size: 0.85rem;
        margin: -2rem 1rem 2rem;
    }
    .lobby-page {
        min-height: 100vh;
        padding: 1rem;
        color: #f5f5f4;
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
        color: #fde68a;
    }
    .lobby-actions {
        margin-bottom: 1.25rem;
    }
    .dnd-lobby-game {
        margin-bottom: 0.5rem;
    }
    .scenario-line {
        margin: 0 0 0.35rem 0.15rem;
        font-size: 0.95rem;
        font-weight: 600;
        color: #fde68a;
    }
</style>
