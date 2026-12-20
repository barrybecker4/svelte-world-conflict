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
        PlatformAuthChip,
        AudioButton
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { HOME_OVERVIEW_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import PlayModeConfig from '#lib/components/config/PlayModeConfig.svelte';
    import type { PlayMode } from '#lib/components/config/playModes.js';
    import type { Difficulty } from '#lib/core/coop/difficulty.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';

    let { data } = $props();

    const GAME_IDENTIFIER = 'q-day';
    const storage = createClientStorage({ prefix: 'qd_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager(),
        platformDisplayName: untrack(() => data.user?.displayName)
    });

    let showInstructionsModal = $state(false);
    let configuring = $state(false);
    let createBusy = $state(false);
    let createError = $state<string | null>(null);

    const modeRoutes: Record<Exclude<PlayMode, 'coop'>, string> = {
        campaign: '/campaign',
        practice: '/practice',
        lab: '/lab'
    };

    function openConfigure() {
        createError = null;
        configuring = true;
    }

    function closeConfigure() {
        configuring = false;
        createError = null;
        createBusy = false;
    }

    function handleSelectMode(mode: Exclude<PlayMode, 'coop'>) {
        void goto(modeRoutes[mode]);
    }

    async function handleCreateCoop(maxPlayers: number, difficulty: Difficulty) {
        if (!lobby.playerName.trim()) {
            lobby.requestName(() => void handleCreateCoop(maxPlayers, difficulty));
            return;
        }
        createBusy = true;
        createError = null;
        lobby.error = null;
        try {
            const result = await GameApiClient.createGame(lobby.playerName, maxPlayers, { difficulty });
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            await goto(playPath(result.gameId));
        } catch (e) {
            createError = e instanceof Error ? e.message : 'Failed to create game';
        } finally {
            createBusy = false;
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
            tutorialCards={HOME_OVERVIEW_CARDS}
            gameTitle="Q-Day"
            subtitle="Toy post-quantum signatures"
            userName={lobby.playerName || undefined}
            version={VERSION}
            oncomplete={() => (showInstructionsModal = false)}
            onclose={() => (showInstructionsModal = false)}
        />
    {/if}

    {#if configuring}
        <div class="config-page">
            <div class="config-audio">
                <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
            </div>
            <PlayModeConfig
                busy={createBusy}
                error={createError}
                onBack={closeConfigure}
                onSelectMode={handleSelectMode}
                onCreateCoop={handleCreateCoop}
            />
        </div>
    {:else if lobby.view === 'home'}
        <div class="home-audio">
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        </div>
        <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
        <div class="home-wrap">
            <div class="toy-row" data-testid="home-toy-banner">
                <ToyBadge />
                <p>Teaching toy — signatures, not encryption. Breakable on purpose. No real keys or secrets.</p>
            </div>
            <Home
                gameTitle="Q-Day"
                tagline="Learn post-quantum signatures before the quantum clock runs out"
                titleGradient={['#5eead4', '#14b8a6']}
                backgroundImageSrc="/images/q-day-home-bg.png"
                backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(19, 78, 74, 0.45))"
                openGamesCount={lobby.games.length}
                onPlayLobby={lobby.goToLobby}
                onConfigureNewGame={openConfigure}
                onHowToPlay={() => (showInstructionsModal = true)}
            />
            <p class="modes-blurb" data-testid="home-modes-blurb">
                Use <strong>Configure new game</strong> to pick Campaign, Practice, Lab, or Lobby co-op.
            </p>
        </div>
    {:else}
        <div class="lobby-page">
            <div class="lobby-header">
                <h1>Q-Day Lobby</h1>
                <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
                <Button variant="primary" onclick={openConfigure}>Create Game</Button>
                <Button variant="ghost" onclick={lobby.goHome}>Back</Button>
            </div>
            <Lobby
                gameTitle="Q-Day"
                maxPlayers={4}
                playerName={lobby.playerName}
                showNameInput={false}
                games={lobby.games}
                loading={lobby.loading}
                error={lobby.error}
                wsConnected={lobby.wsConnected}
                gamesManager={lobby.gamesManager ?? undefined}
                joinMode="slots"
                onCreateGame={openConfigure}
                onNameSubmit={lobby.handleNameSubmit}
                onNameChange={lobby.handleNameChange}
                onRetry={() => lobby.gamesManager?.loadOpenGames()}
                onbackHome={lobby.goHome}
                onhowToPlay={() => (showInstructionsModal = true)}
            />
        </div>
    {/if}
{/if}

<style>
    .home-audio,
    .config-audio {
        position: fixed;
        top: 1rem;
        right: 1rem;
        z-index: 20;
    }
    .config-page {
        min-height: 100vh;
        padding-top: 0.5rem;
    }
    .home-wrap {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
        padding-top: 0.5rem;
    }
    .toy-row {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        max-width: 36rem;
        padding: 0.55rem 0.85rem;
        border-radius: 0.5rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 45%, transparent);
        background: color-mix(in srgb, var(--game-accent-900) 40%, transparent);
    }
    .toy-row p {
        margin: 0;
        font-size: 0.85rem;
        color: #cbd5e1;
        line-height: 1.4;
    }
    .modes-blurb {
        margin: 0;
        font-size: 0.9rem;
        color: #94a3b8;
        text-align: center;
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
</style>
