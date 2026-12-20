<script lang="ts">
    import { untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { playPath, Lobby, Home, Button, useLobbyHomePage, NameGateScreen, PlatformAuthChip } from 'shared-ui';
    import {
        DEFAULT_END_CONDITION,
        DEFAULT_FIRST_TO_N,
        DEFAULT_HINT_LEVEL,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_TIMED_SECONDS,
        MAX_PLAYERS
    } from '#lib/game/constants.js';
    import { clampMaxPlayers } from '#lib/game/gameOptions.js';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_TITLE
    } from '#lib/config/gameBranding.js';
    import LegalFooter from '#lib/components/shared/LegalFooter.svelte';
    import NewGameOptionsFields from '#lib/components/NewGameOptionsFields.svelte';
    import NewGameDialog from '#lib/components/NewGameDialog.svelte';
    import MatchwiseInstructionsModal from '#lib/components/MatchwiseInstructionsModal.svelte';
    import { joinMatchwiseGame, saveMatchwisePlayerSession } from '#lib/client/playerSession.js';
    import { getErrorMessage } from '#lib/errorMessage.js';
    import { playWindows } from '#lib/config/playWindows.js';
    import type { EndCondition, FirstToNTarget, HintLevel, TimedSeconds } from '#lib/game/types.js';

    let { data } = $props();

    const storage = createClientStorage({ prefix: 'matchwise_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager(),
        platformDisplayName: untrack(() => data.user?.displayName)
    });

    let showInstructionsModal = $state(false);
    let showNewGameDialog = $state(false);
    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let endCondition = $state<EndCondition>(DEFAULT_END_CONDITION);
    let timedSeconds = $state<TimedSeconds>(DEFAULT_TIMED_SECONDS);
    let firstToN = $state<FirstToNTarget>(DEFAULT_FIRST_TO_N);
    let hintLevel = $state<HintLevel>(DEFAULT_HINT_LEVEL);

    async function createAndGo() {
        if (!lobby.playerName.trim()) return;
        lobby.error = null;
        const resolvedMax = clampMaxPlayers(maxPlayers);
        maxPlayers = resolvedMax;
        try {
            const result = await GameApiClient.createGame(lobby.playerName, {
                maxPlayers: resolvedMax,
                endCondition,
                timedSeconds: Number(timedSeconds) as TimedSeconds,
                firstToN: Number(firstToN) as FirstToNTarget,
                hintLevel
            });
            showNewGameDialog = false;
            saveMatchwisePlayerSession(storage, result.gameId, result.player);
            await goto(playPath(result.gameId));
        } catch (e) {
            lobby.error = getErrorMessage(e) || 'Failed to create game';
        }
    }

    async function handleJoinByGameId(gameId: string) {
        if (!gameId.trim()) throw new Error('Enter a game ID to join.');
        if (!lobby.playerName.trim()) throw new Error('Enter your name first.');
        try {
            await joinMatchwiseGame(storage, gameId, lobby.playerName);
            await goto(playPath(gameId.trim()));
        } catch (e) {
            throw new Error(getErrorMessage(e) || 'Failed to join game', { cause: e });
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
    bind:endCondition
    bind:timedSeconds
    bind:firstToN
    bind:hintLevel
    error={lobby.error}
    onclose={() => (showNewGameDialog = false)}
    oncreate={createAndGo}
/>

{#if lobby.view === 'name'}
    <div class="name-screen">
        <NameGateScreen
            gameTitle={GAME_TITLE}
            bind:playerName={lobby.playerName}
            onsubmit={lobby.handleNameSubmit}
        >
            {#snippet footer()}
                <LegalFooter compact />
            {/snippet}
        </NameGateScreen>
    </div>
{:else if lobby.view === 'home'}
    <div class="home-wrap">
        <PlatformAuthChip
            user={data.user}
            signInUrl={data.signInUrl}
            accountProfileUrl={data.accountProfileUrl}
        />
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
            playWindowSchedule={playWindows}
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
            <NewGameOptionsFields
                bind:maxPlayers
                bind:endCondition
                bind:timedSeconds
                bind:firstToN
                bind:hintLevel
            />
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
            playWindowSchedule={playWindows}
        />
    </div>
{/if}

<style>
    .name-screen {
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
