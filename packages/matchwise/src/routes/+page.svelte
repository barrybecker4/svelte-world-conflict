<script lang="ts">
    import { goto } from '$app/navigation';
    import { Lobby, Home, Button, useLobbyHomePage } from 'shared-ui';
    import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS } from '$lib/game/constants';
    import { clampMaxPlayers } from '$lib/game/gameOptions';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { OpenGamesManager, type OpenGameDisplay } from '$lib/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_TITLE
    } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import NewGameOptionsFields from '$lib/components/NewGameOptionsFields.svelte';
    import NewGameDialog from '$lib/components/NewGameDialog.svelte';
    import MatchwiseInstructionsModal from '$lib/components/MatchwiseInstructionsModal.svelte';
    import { joinMatchwiseGame, saveMatchwisePlayerSession } from '$lib/client/playerSession';
    import { getErrorMessage } from '$lib/errorMessage';

    const storage = createClientStorage({ prefix: 'matchwise_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager()
    });

    let showInstructionsModal = $state(false);
    let showNewGameDialog = $state(false);
    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let showTriads = $state(false);

    async function createAndGo() {
        if (!lobby.playerName.trim()) return;
        lobby.error = null;
        const resolvedMax = clampMaxPlayers(maxPlayers);
        maxPlayers = resolvedMax;
        try {
            const result = await GameApiClient.createGame(lobby.playerName, {
                maxPlayers: resolvedMax,
                showTriads
            });
            showNewGameDialog = false;
            saveMatchwisePlayerSession(storage, result.gameId, result.player);
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            lobby.error = getErrorMessage(e) || 'Failed to create game';
        }
    }

    async function handleJoinByGameId(gameId: string) {
        if (!lobby.playerName.trim() || !gameId.trim()) return;
        lobby.error = null;
        try {
            await joinMatchwiseGame(storage, gameId, lobby.playerName);
            await goto(`/game/${gameId.trim()}`);
        } catch (e) {
            lobby.error = getErrorMessage(e) || 'Failed to join game';
        }
    }
</script>

<MatchwiseInstructionsModal
    open={showInstructionsModal}
    userName={lobby.playerName || undefined}
    onclose={() => (showInstructionsModal = false)}
/>

<NewGameDialog
    open={showNewGameDialog && lobby.view === 'home'}
    bind:maxPlayers
    bind:showTriads
    error={lobby.error}
    onclose={() => (showNewGameDialog = false)}
    oncreate={createAndGo}
/>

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
            titleGradient={['#27a645', '#1cb3d9']}
            backgroundImageSrc="/images/matchwise-home-bg.png"
            backgroundGradient="linear-gradient(135deg, rgba(27, 34, 44, 0.68), rgba(26, 46, 61, 0.45))"
            openGamesCount={lobby.games.length}
            onPlayLobby={lobby.goToLobby}
            onConfigureNewGame={() => {
                lobby.error = null;
                showNewGameDialog = true;
            }}
            onHowToPlay={() => (showInstructionsModal = true)}
            onJoin={handleJoinByGameId}
        />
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
            <NewGameOptionsFields bind:maxPlayers bind:showTriads />
            <Button variant="primary" onclick={createAndGo}>Create Game</Button>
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
            onNameSubmit={lobby.handleNameSubmit}
            onNameChange={lobby.handleNameChange}
            onRetry={() => lobby.gamesManager?.loadOpenGames()}
            onbackHome={lobby.goHome}
        />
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
        background: linear-gradient(135deg, #1b222c 0%, #1a2e3d 50%, #1b222c 100%);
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
        border: 1px solid var(--color-border, #3a4556);
        background: var(--color-surface-raised, #252d3a);
        color: #fafafa;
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
        border: 1px solid var(--color-border, #3a4556);
        border-radius: 0.75rem;
        padding: 1rem;
        margin-bottom: 1rem;
        background: var(--color-surface-raised, #252d3a);
    }

    .create-panel h2 {
        margin: 0 0 0.75rem;
        font-size: 1rem;
    }
</style>
