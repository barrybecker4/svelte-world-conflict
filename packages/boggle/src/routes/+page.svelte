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
        DEFAULT_BOARD_SIZE,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_ROUND_DURATION_MINUTES,
        MAX_PLAYERS,
        type BoardSize
    } from '#lib/game/constants.js';
    import { clampMaxPlayers, clampRoundDurationMinutes } from '#lib/game/gameOptions.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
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
    import { saveBogglePlayerSession } from '#lib/client/playerSession.js';
    import { getErrorMessage } from '#lib/errorMessage.js';
    import { playWindows } from '#lib/config/playWindows.js';

    let { data } = $props();

    const storage = createClientStorage({ prefix: 'boggle_' });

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
    let roundDurationMinutes = $state(DEFAULT_ROUND_DURATION_MINUTES);
    let boardSize = $state<BoardSize>(DEFAULT_BOARD_SIZE);

    async function createAndGo() {
        if (!lobby.playerName.trim()) {
            lobby.requestName(() => void createAndGo());
            return;
        }
        lobby.error = null;
        const resolvedMax = clampMaxPlayers(maxPlayers);
        const resolvedMinutes = clampRoundDurationMinutes(roundDurationMinutes);
        maxPlayers = resolvedMax;
        roundDurationMinutes = resolvedMinutes;
        try {
            const result = await GameApiClient.createGame(lobby.playerName, {
                maxPlayers: resolvedMax,
                roundDurationMinutes: resolvedMinutes,
                boardSize
            });
            showNewGameDialog = false;
            saveBogglePlayerSession(storage, result.gameId, result.player);
            await goto(playPath(result.gameId));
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
                        Set player seats, board size, and round length. The host can start when ready, or the game
                        auto-starts when all seats are filled.
                    </p>
                    <div class="dialog-fields">
                        <NewGameOptionsFields bind:maxPlayers bind:boardSize bind:roundDurationMinutes />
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
                titleGradient={['#34d399', '#a78bfa']}
                backgroundImageSrc="/images/boggle-home-bg.png"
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
                <NewGameOptionsFields bind:maxPlayers bind:boardSize bind:roundDurationMinutes layout="row" />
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
            linear-gradient(135deg, rgba(9, 9, 11, 0.72), rgba(24, 24, 27, 0.48)), url('/images/boggle-home-bg.png');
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

    .dialog-fields {
        display: block;
    }

    .dialog-fields :global(.stack) {
        gap: 0.75rem;
    }

    .dialog-fields :global(label) {
        font-size: 0.875rem;
    }

    .dialog-fields :global(input),
    .dialog-fields :global(select) {
        padding: 0.5rem 0.65rem;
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
