<script lang="ts">
    import { untrack } from 'svelte';
    import { GameInstructionsModal, Lobby, NameInput, PlatformAuthChip, useLobbyWebSocket } from 'shared-ui';
    import Home from '#lib/components/home/Home.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { useHomeLobbyPage } from '#lib/routes/home/useHomeLobbyPage.svelte';
    import { playWindows } from '#lib/config/playWindows.js';

    let { data } = $props();
    const page = useHomeLobbyPage(untrack(() => data.user?.displayName ?? null));

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'snake',
        onUpdate: message => {
            page.handleLobbyUpdate(message);
        },
        enabled: () => page.shouldEnableLobbyWs(),
        onConnectionChange: connected => {
            page.setWsConnected(connected);
        }
    });
</script>

<svelte:head>
    <title>Snake</title>
</svelte:head>

{#if page.showNameInput}
    <div class="name-entry-screen">
        <NameInput
            initialName={page.playerName}
            onsubmit={page.handleNameSubmitFromInput}
            title={page.playerName ? 'Change Your Callsign' : 'Enter Your Callsign'}
            showBackToGames={!page.playerName}
            autofocus={true}
        />
        {#if page.playerName}
            <button type="button" class="link-button" onclick={page.cancelEditName} data-testid="cancel-name-change">
                Keep “{page.playerName}”
            </button>
        {/if}
    </div>
{:else}
    <div class="page">
        {#if page.currentView === 'home'}
            <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
            <p class="callsign-row" data-testid="callsign-row">
                {#if page.playerName}
                    Playing as <strong>{page.playerName}</strong>
                    <button type="button" class="link-button" onclick={page.editName} data-testid="change-name-button">
                        Change
                    </button>
                {:else}
                    Enter a name when you join or create a game.
                {/if}
            </p>
            <Home
                openGamesCount={page.games.length}
                onPlayLobby={page.goLobby}
                onConfigureNewGame={page.goConfigure}
                onHowToPlay={page.openInstructions}
                playWindowSchedule={playWindows}
            />
        {:else if page.currentView === 'configure'}
            <GameConfiguration
                onBackHome={page.goHome}
                onEditName={page.editName}
                onGameCreated={page.handleGameCreated}
            />
        {:else if page.currentView === 'lobby'}
            <Lobby
                gameTitle="Snake"
                maxPlayers={SNAKE_CONSTANTS.MAX_PLAYERS}
                playerName={page.playerName}
                showNameInput={false}
                games={page.games}
                loading={page.loading}
                error={page.error}
                wsConnected={page.wsConnected}
                gamesManager={page.gamesManager}
                joinMode="single"
                joinPrompt="join an open game"
                onNameSubmit={page.handleNameSubmit}
                onNameChange={page.handleNameChange}
                onRetry={page.handleRetry}
                onCreateGame={page.goConfigure}
                onbackHome={page.goHome}
                onhowToPlay={page.openInstructions}
                playWindowSchedule={playWindows}
            />
        {/if}

        <footer class="version">v{VERSION}</footer>
    </div>
{/if}

{#if page.showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Snake"
        userName={page.playerName}
        version={VERSION}
        oncomplete={page.closeInstructions}
    />
{/if}

<style>
    .name-entry-screen {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: linear-gradient(135deg, var(--bg-lobby-overlay) 0%, var(--bg-lobby) 100%);
    }

    .page {
        flex: 1;
        min-height: 0;
        padding-bottom: 2rem;
    }

    .callsign-row {
        margin: 0 auto 1rem;
        padding: 0 1rem;
        text-align: center;
        font-size: 0.9rem;
        color: var(--text-secondary);
    }

    .link-button {
        background: none;
        border: none;
        padding: 0.25rem 0.5rem;
        color: var(--game-accent-soft, var(--game-accent));
        font: inherit;
        text-decoration: underline;
        cursor: pointer;
        touch-action: manipulation;
    }

    .link-button:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
        border-radius: 4px;
    }

    .version {
        text-align: center;
        color: var(--text-tertiary);
        font-size: 0.75rem;
        margin-top: 2rem;
    }
</style>
