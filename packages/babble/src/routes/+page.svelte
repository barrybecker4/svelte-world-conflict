<script lang="ts">
    import { untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        Lobby,
        Home,
        GameInstructionsModal,
        Panel,
        Button,
        useLobbyHomePage,
        NameInput,
        PlatformAuthChip
    } from 'shared-ui';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import {
        DEFAULT_HINTS_ENABLED,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_PLAY_MODE,
        DEFAULT_TURN_SECONDS,
        MAX_PLAYERS,
        type PlayMode
    } from '#lib/game/constants.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_INSTRUCTIONS_SUBTITLE,
        GAME_TITLE
    } from '#lib/config/gameBranding.js';
    import LegalFooter from '#lib/components/shared/LegalFooter.svelte';
    import NewGameOptionsFields from '#lib/components/NewGameOptionsFields.svelte';
    import { createBabbleGameAndGoto } from '#lib/client/createGameFlow.js';
    import { resolveCreateGameOptions } from '#lib/game/lobby/gameOptions.js';
    import { getErrorMessage } from '#lib/errorMessage.js';
    import { playWindows } from '#lib/config/playWindows.js';

    let { data } = $props();

    const storage = createClientStorage({ prefix: 'babble_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager(),
        platformDisplayName: untrack(() => data.user?.displayName)
    });

    let showInstructionsModal = $state(false);
    let showNewGameDialog = $state(false);
    let showStats = $state(false);

    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let playMode = $state<PlayMode>(DEFAULT_PLAY_MODE);
    let hintsEnabled = $state(DEFAULT_HINTS_ENABLED);
    let turnSeconds = $state<number | null>(DEFAULT_TURN_SECONDS);

    async function createAndGo() {
        if (!lobby.playerName.trim()) {
            lobby.requestName(() => void createAndGo());
            return;
        }
        lobby.error = null;
        const opts = resolveCreateGameOptions({ maxPlayers, playMode, hintsEnabled, turnSeconds });
        maxPlayers = opts.maxPlayers;
        playMode = opts.playMode;
        hintsEnabled = opts.hintsEnabled;
        turnSeconds = opts.turnSeconds;
        try {
            await createBabbleGameAndGoto(storage, lobby.playerName, opts);
            showNewGameDialog = false;
        } catch (e) {
            lobby.error = getErrorMessage(e) || 'Failed to create game';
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
            gameTitle={GAME_TITLE}
            subtitle={GAME_INSTRUCTIONS_SUBTITLE}
            userName={lobby.playerName || undefined}
            version={VERSION}
            oncomplete={() => (showInstructionsModal = false)}
            onclose={() => (showInstructionsModal = false)}
        >
            {#snippet legalFooter()}
                <LegalFooter />
            {/snippet}
        </GameInstructionsModal>
    {/if}

    {#if showNewGameDialog && lobby.view === 'home'}
        <div
            class="dialog-backdrop"
            role="presentation"
            onclick={() => (showNewGameDialog = false)}
            onkeydown={e => {
                if (e.key === 'Escape') showNewGameDialog = false;
            }}
        >
            <div
                class="dialog-wrap"
                role="dialog"
                aria-modal="true"
                aria-labelledby="new-game-title"
                tabindex="-1"
                onclick={e => e.stopPropagation()}
                onkeydown={e => e.stopPropagation()}
            >
                <Panel variant="dark" size="md" customClass="new-game-panel">
                    <h2 id="new-game-title" class="dialog-title">Configure new game</h2>
                    <p class="dialog-hint">
                        Choose seats, turn vs async play, turn timer, and whether move hints are enabled.
                    </p>
                    <div class="dialog-fields">
                        <NewGameOptionsFields bind:maxPlayers bind:playMode bind:hintsEnabled bind:turnSeconds />
                    </div>
                    {#if lobby.error}
                        <p class="dialog-err">{lobby.error}</p>
                    {/if}
                    <div class="dialog-actions">
                        <Button variant="ghost" onclick={() => (showNewGameDialog = false)}>Cancel</Button>
                        <Button variant="primary" onclick={createAndGo}>Create Game</Button>
                    </div>
                </Panel>
            </div>
        </div>
    {/if}

    {#if lobby.view === 'home'}
        <div class="home-wrap">
            <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
            <Home
                gameTitle={GAME_TITLE}
                tagline={GAME_HOME_TAGLINE}
                titleGradient={['#22d3ee', '#a3e635']}
                backgroundImageSrc="/images/babble-home-bg.png"
                backgroundGradient="linear-gradient(135deg, rgba(9, 9, 11, 0.72), rgba(24, 24, 27, 0.48))"
                openGamesCount={lobby.games.length}
                onPlayLobby={lobby.goToLobby}
                onConfigureNewGame={() => {
                    lobby.error = null;
                    showNewGameDialog = true;
                }}
                onHowToPlay={() => (showInstructionsModal = true)}
                playWindowSchedule={playWindows}
            >
                {#snippet statsButton()}
                    <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
                {/snippet}

                {#snippet statsModal()}
                    <HistoricalStatsModal bind:isOpen={showStats} />
                {/snippet}
            </Home>
            <div class="home-legal">
                <LegalFooter compact />
            </div>
        </div>
    {:else}
        <div class="lobby-page">
            <div class="lobby-header">
                <h1>{GAME_TITLE} lobby</h1>
                <Button variant="ghost" onclick={lobby.goHome}>Back</Button>
            </div>
            <div class="create-panel">
                <h2>New game options</h2>
                <NewGameOptionsFields bind:maxPlayers bind:playMode bind:hintsEnabled bind:turnSeconds layout="row" />
                <Button variant="primary" onclick={createAndGo}>Create Game</Button>
            </div>
            <Lobby
                gameTitle={GAME_TITLE}
                maxPlayers={MAX_PLAYERS}
                playerName={lobby.playerName}
                showNameInput={false}
                games={lobby.games}
                loading={lobby.loading}
                error={lobby.error}
                wsConnected={lobby.wsConnected}
                gamesManager={lobby.gamesManager ?? undefined}
                joinMode="single"
                joinPrompt="join an open game"
                onCreateGame={createAndGo}
                onNameSubmit={lobby.handleNameSubmit}
                onNameChange={lobby.handleNameChange}
                onRetry={() => lobby.gamesManager?.loadOpenGames()}
                onbackHome={lobby.goHome}
                playWindowSchedule={playWindows}
            />
        </div>
    {/if}
{/if}

<style>
    .name-screen {
        background-image:
            linear-gradient(135deg, rgba(9, 9, 11, 0.72), rgba(24, 24, 27, 0.48)), url('/images/babble-home-bg.png');
        background-size: cover;
        background-position: center;
    }

    .home-wrap {
        position: relative;
        min-height: 100dvh;
    }

    .home-legal {
        position: absolute;
        bottom: 0;
        left: 0;
        right: 0;
        display: flex;
        justify-content: center;
        padding: 0 1rem 1.25rem;
        pointer-events: none;
    }

    .home-legal :global(.legal-footer) {
        pointer-events: auto;
    }

    .dialog-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 50;
        padding: 1rem;
    }

    .dialog-wrap {
        width: min(100%, 24rem);
    }

    .dialog-title {
        font-size: 1.125rem;
        margin-bottom: 0.5rem;
    }

    .dialog-hint {
        font-size: 0.875rem;
        color: #a1a1aa;
        margin-bottom: 1rem;
    }

    .dialog-err {
        color: #f87171;
        font-size: 0.875rem;
        margin-top: 0.75rem;
    }

    .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 1rem;
    }

    .lobby-page {
        min-height: 100vh;
        padding: 1rem;
    }

    .lobby-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 1rem;
    }

    .lobby-header h1 {
        margin: 0;
        font-size: 1.5rem;
    }

    .create-panel {
        border: 1px solid #3f3f46;
        border-radius: 0.75rem;
        padding: 1rem;
        margin-bottom: 1rem;
        background: #18181b;
    }

    .create-panel h2 {
        margin: 0 0 0.75rem;
        font-size: 1rem;
    }
</style>
