<script lang="ts">
    import { untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        Lobby,
        Home,
        GameInstructionsModal,
        Button,
        useLobbyHomePage,
        NameInput,
        PlatformAuthChip
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import NewGameDialog from '#lib/components/NewGameDialog.svelte';
    import {
        DEFAULT_GAME_DURATION,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_RATING_FILTER,
        DEFAULT_TIME_LIMIT_MINUTES,
        DEFAULT_TIMERS_ENABLED,
        MAX_PLAYERS
    } from '#lib/game/constants.js';
    import type { TimeLimitMinutes } from '#lib/core/constants.js';
    import type { ContentRating, GameDuration } from '#lib/game/types.js';

    let { data } = $props();

    const GAME_IDENTIFIER = 'ethics-check';
    const storage = createClientStorage({ prefix: 'echeck_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager(),
        platformDisplayName: untrack(() => data.user?.displayName)
    });

    let showInstructionsModal = $state(false);
    let showCreate = $state(false);
    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let selectedRatings = $state<ContentRating[]>([...DEFAULT_RATING_FILTER]);
    let selectedTags = $state<string[]>([]);
    let gameDuration = $state<GameDuration>(DEFAULT_GAME_DURATION);
    let timersEnabled = $state(DEFAULT_TIMERS_ENABLED);
    let timeLimitMinutes = $state<TimeLimitMinutes>(DEFAULT_TIME_LIMIT_MINUTES);

    function openCreate() {
        lobby.error = null;
        showCreate = true;
    }

    async function handleCreateGame() {
        if (!lobby.playerName.trim()) {
            lobby.requestName(() => void handleCreateGame());
            return;
        }
        if (selectedRatings.length === 0) {
            lobby.error = 'Select at least one content rating';
            return;
        }
        lobby.error = null;
        try {
            const result = await GameApiClient.createGame(lobby.playerName, {
                maxPlayers,
                ratings: selectedRatings,
                tagFilter: selectedTags,
                gameDuration,
                timersEnabled,
                timeLimitMinutes: Number(timeLimitMinutes) as TimeLimitMinutes
            });
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            showCreate = false;
            await goto(playPath(result.gameId));
        } catch (e) {
            lobby.error = e instanceof Error ? e.message : 'Failed to create game';
        }
    }
</script>

{#if lobby.showNameInput}
    <div class="name-screen">
        <NameInput
            value={lobby.playerName}
            title="Enter your name"
            buttonText="Continue"
            autofocus={true}
            onsubmit={({ name }) => lobby.handleNameSubmit(name)}
        />
        <button type="button" onclick={() => lobby.cancelNameRequest()}>Cancel</button>
    </div>
{:else}
    {#if showInstructionsModal}
        <GameInstructionsModal
            tutorialCards={TUTORIAL_CARDS}
            gameTitle="Ethics Check"
            subtitle="Moral dilemmas · bluffing · jury votes or AI judge"
            userName={lobby.playerName || undefined}
            version={VERSION}
            oncomplete={() => (showInstructionsModal = false)}
            onclose={() => (showInstructionsModal = false)}
        />
    {/if}

    <NewGameDialog
        open={showCreate}
        bind:maxPlayers
        bind:selectedRatings
        bind:selectedTags
        bind:gameDuration
        bind:timersEnabled
        bind:timeLimitMinutes
        error={lobby.error}
        onclose={() => (showCreate = false)}
        oncreate={handleCreateGame}
    />

    {#if lobby.view === 'home'}
        <div class="home-wrap">
            <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
            <Home
                gameTitle="Ethics Check"
                tagline="Would you? Could you? Prove it."
                titleGradient={['#f59e0b', '#a855f7']}
                backgroundImageSrc="/images/ethics-check-home-bg.png"
                backgroundGradient="linear-gradient(135deg, rgba(9, 9, 11, 0.72), rgba(67, 20, 7, 0.4))"
                openGamesCount={lobby.games.length}
                onPlayLobby={lobby.goToLobby}
                onConfigureNewGame={openCreate}
                onHowToPlay={() => (showInstructionsModal = true)}
            />
        </div>
    {:else}
        <div class="lobby-page">
            <div class="lobby-header">
                <h1>Ethics Check Lobby</h1>
                <Button variant="ghost" onclick={lobby.goHome}>Back</Button>
            </div>
            <Lobby
                gameTitle="Ethics Check"
                maxPlayers={MAX_PLAYERS}
                playerName={lobby.playerName}
                showNameInput={false}
                games={lobby.games}
                loading={lobby.loading}
                error={lobby.error}
                wsConnected={lobby.wsConnected}
                gamesManager={lobby.gamesManager ?? undefined}
                joinMode="single"
                onCreateGame={openCreate}
                onNameSubmit={lobby.handleNameSubmit}
                onNameChange={lobby.handleNameChange}
                onRetry={() => lobby.gamesManager?.loadOpenGames()}
                onbackHome={lobby.goHome}
            />
        </div>
    {/if}
{/if}

<style>
    .lobby-page {
        max-width: 960px;
        margin: 0 auto;
        padding: 1rem;
        padding-top: calc(1rem + env(safe-area-inset-top, 0px));
        padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
        padding-left: calc(1rem + env(safe-area-inset-left, 0px));
        padding-right: calc(1rem + env(safe-area-inset-right, 0px));
        box-sizing: border-box;
    }
    .lobby-header {
        display: flex;
        gap: 0.75rem;
        align-items: center;
        flex-wrap: wrap;
        margin-bottom: 1rem;
    }
    .name-screen {
        display: grid;
        place-items: center;
        min-height: 60dvh;
        padding: max(1rem, env(safe-area-inset-top, 0px)) max(1rem, env(safe-area-inset-right, 0px))
            max(1rem, env(safe-area-inset-bottom, 0px)) max(1rem, env(safe-area-inset-left, 0px));
        gap: 1rem;
        box-sizing: border-box;
    }

    .home-wrap {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        padding-top: env(safe-area-inset-top, 0px);
        padding-bottom: env(safe-area-inset-bottom, 0px);
    }

    .home-wrap :global(.platform-auth-chip) {
        flex-shrink: 0;
        margin-bottom: 0.75rem;
        margin-top: 0.75rem;
        position: relative;
        z-index: 2;
    }

    .home-wrap :global(.home-bg) {
        flex: 1;
        min-height: 0;
        padding: 1.25rem max(1rem, env(safe-area-inset-right, 0px)) 1.5rem max(1rem, env(safe-area-inset-left, 0px));
        box-sizing: border-box;
        align-items: flex-start;
    }

    .home-wrap :global(.home-panel) {
        padding-top: 2.75rem;
    }

    :global(.lobby-overlay) {
        padding: max(1rem, env(safe-area-inset-top, 0px)) max(1rem, env(safe-area-inset-right, 0px))
            max(1rem, env(safe-area-inset-bottom, 0px)) max(1rem, env(safe-area-inset-left, 0px));
        box-sizing: border-box;
    }

    :global(.lobby-container) {
        max-height: min(80dvh, 100%);
    }
</style>
