<script lang="ts">
    import { goto } from '$app/navigation';
    import { Lobby, Home, GameInstructionsModal, Panel, Button, Spinner, useLobbyHomePage } from 'shared-ui';
    import type { LobbyGameRow } from 'shared-ui';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';
    import {
        MAX_PLAYERS,
        type Difficulty,
        type GridSize,
        type MistakeLimit,
        type PlayMode
    } from '$lib/game/constants';
    import { clampMaxPlayers } from '$lib/game/gameOptions';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { OpenGamesManager, type OpenGameDisplay } from '$lib/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_INSTRUCTIONS_SUBTITLE,
        GAME_TITLE
    } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import NewGameOptionsFields from '$lib/components/NewGameOptionsFields.svelte';
    import {
        loadGameConfiguration,
        saveGameConfiguration
    } from '$lib/client/gameConfigStorage';
    import { joinSudokuGame, saveSudokuPlayerSession } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';

    const storage = createClientStorage({ prefix: 'sudoku_race_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager()
    });

    let showInstructionsModal = $state(false);
    let showNewGameDialog = $state(false);
    let showStats = $state(false);
    let creating = $state(false);

    function getJoiningLoadingText(game: LobbyGameRow): string {
        return game.playerCount + 1 >= game.maxPlayers ? 'Generating puzzle…' : 'Joining…';
    }

    const initialConfig = loadGameConfiguration();
    let maxPlayers = $state(initialConfig.maxPlayers);
    let playMode = $state<PlayMode>(initialConfig.playMode);
    let difficulty = $state<Difficulty>(initialConfig.difficulty);
    let gridSize = $state<GridSize>(initialConfig.gridSize);
    let allowValidation = $state(initialConfig.allowValidation);
    let showValidationReasons = $state(initialConfig.showValidationReasons);
    let allowPencilMarks = $state(initialConfig.allowPencilMarks);
    let allowCellNotes = $state(initialConfig.allowCellNotes);
    let mistakeLimit = $state<MistakeLimit>(initialConfig.mistakeLimit);

    $effect(() => {
        saveGameConfiguration({
            maxPlayers,
            playMode,
            difficulty,
            gridSize,
            allowValidation,
            showValidationReasons,
            allowPencilMarks,
            allowCellNotes,
            mistakeLimit
        });
    });

    async function createAndGo() {
        if (!lobby.playerName.trim() || creating) return;
        lobby.error = null;
        maxPlayers = clampMaxPlayers(maxPlayers);
        creating = true;
        try {
            const result = await GameApiClient.createGame(lobby.playerName, {
                maxPlayers,
                playMode,
                difficulty,
                gridSize,
                allowValidation,
                showValidationReasons,
                allowPencilMarks,
                allowCellNotes,
                mistakeLimit
            });
            showNewGameDialog = false;
            saveSudokuPlayerSession(storage, result.gameId, result.player);
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            lobby.error = getErrorMessage(e) || 'Failed to create game';
        } finally {
            creating = false;
        }
    }

    async function handleJoinByGameId(gameId: string) {
        if (!lobby.playerName.trim() || !gameId.trim()) return;
        lobby.error = null;
        try {
            await joinSudokuGame(storage, gameId, lobby.playerName);
            await goto(`/game/${gameId.trim()}`);
        } catch (e) {
            lobby.error = getErrorMessage(e) || 'Failed to join game';
        }
    }
</script>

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
                    Choose mode, grid size, and options. The host can start when ready, or the game auto-starts when all
                    seats are filled.
                </p>
                <div class="dialog-fields">
                    <NewGameOptionsFields
                        bind:maxPlayers
                        bind:playMode
                        bind:difficulty
                        bind:gridSize
                        bind:allowValidation
                        bind:showValidationReasons
                        bind:allowPencilMarks
                        bind:allowCellNotes
                        bind:mistakeLimit
                    />
                </div>
                {#if lobby.error}
                    <p class="dialog-err">{lobby.error}</p>
                {/if}
                <div class="dialog-actions">
                    <Button variant="ghost" disabled={creating} onclick={() => (showNewGameDialog = false)}>
                        Cancel
                    </Button>
                    <Button variant="primary" loading={creating} disabled={creating} onclick={createAndGo}>
                        {creating
                            ? maxPlayers === 1
                                ? 'Generating puzzle…'
                                : 'Creating…'
                            : 'Create Game'}
                    </Button>
                </div>
            </Panel>
            {#if creating}
                <div class="create-busy-overlay" role="status" aria-live="polite">
                    <Spinner
                        size="lg"
                        text={maxPlayers === 1 ? 'Generating puzzle…' : 'Creating game…'}
                    />
                </div>
            {/if}
        </div>
    </div>
{/if}

{#if lobby.view === 'name'}
    <div class="name-screen">
        <h1>{GAME_TITLE}</h1>
        <p>Enter your name to continue</p>
        <form
            class="name-form"
            onsubmit={e => {
                e.preventDefault();
                const input = (e.currentTarget.elements as HTMLFormControlsCollection).namedItem('name') as
                    | HTMLInputElement
                    | undefined;
                if (input?.value?.trim()) lobby.handleNameSubmit(input.value.trim());
            }}
        >
            <input type="text" name="name" placeholder="Player name..." bind:value={lobby.playerName} />
            <Button variant="primary" type="submit">Continue</Button>
        </form>
        <LegalFooter compact />
    </div>
{:else if lobby.view === 'home'}
    <div class="home-wrap">
        <Home
            gameTitle={GAME_TITLE}
            tagline={GAME_HOME_TAGLINE}
            titleGradient={['#38bdf8', '#818cf8']}
            backgroundImageSrc="/images/sudoku-race-home-bg.png"
            backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.68), rgba(15, 23, 42, 0.45))"
            openGamesCount={lobby.games.length}
            onPlayLobby={lobby.goToLobby}
            onConfigureNewGame={() => {
                lobby.error = null;
                showNewGameDialog = true;
            }}
            onHowToPlay={() => (showInstructionsModal = true)}
            onJoin={handleJoinByGameId}
            joinLoadingText="Joining… puzzle generation can take a few seconds."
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
            <NewGameOptionsFields
                bind:maxPlayers
                bind:playMode
                bind:difficulty
                bind:gridSize
                bind:allowValidation
                bind:showValidationReasons
                bind:allowPencilMarks
                bind:allowCellNotes
                bind:mistakeLimit
            />
            <Button variant="primary" loading={creating} disabled={creating} onclick={createAndGo}>
                {creating
                    ? maxPlayers === 1
                        ? 'Generating puzzle…'
                        : 'Creating…'
                    : 'Create Game'}
            </Button>
        </div>
        <Lobby
            gameTitle={GAME_TITLE}
            maxPlayers={MAX_PLAYERS}
            playerName={lobby.playerName}
            showNameInput={lobby.showNameInput}
            games={lobby.games}
            loading={lobby.loading}
            error={lobby.error}
            wsConnected={lobby.wsConnected}
            gamesManager={lobby.gamesManager ?? undefined}
            joinMode="single"
            joinPrompt="join an open game"
            getJoiningLoadingText={getJoiningLoadingText}
            onNameSubmit={lobby.handleNameSubmit}
            onNameChange={lobby.handleNameChange}
            onRetry={() => lobby.gamesManager?.loadOpenGames()}
            onbackHome={lobby.goHome}
        />
        {#if creating}
            <div class="page-busy-overlay" role="status" aria-live="polite">
                <Spinner
                    size="lg"
                    text={maxPlayers === 1 ? 'Generating puzzle…' : 'Creating game…'}
                />
            </div>
        {/if}
    </div>
{/if}

<style>
    .name-screen {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        padding: 1rem;
        background: linear-gradient(135deg, #0f172a, #1e1b4b);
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

    .name-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: min(100%, 20rem);
    }

    .name-form input {
        padding: 0.65rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #18181b;
        color: #fafafa;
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
        position: relative;
        width: min(100%, 24rem);
    }

    .create-busy-overlay,
    .page-busy-overlay {
        position: absolute;
        inset: 0;
        z-index: 3;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.5rem;
        border-radius: inherit;
        background: rgba(15, 23, 42, 0.78);
        backdrop-filter: blur(2px);
    }

    .page-busy-overlay {
        position: fixed;
        border-radius: 0;
        z-index: 60;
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
