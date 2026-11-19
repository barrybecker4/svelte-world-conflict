<script lang="ts">
    import { untrack } from 'svelte';
    import {
        GameInstructionsModal,
        Lobby,
        NameInput,
        PlatformAuthChip,
        useLobbyWebSocket
    } from 'shared-ui';
    import Home from '#lib/components/home/Home.svelte';
    import GameConfiguration from '#lib/components/configuration/GameConfiguration.svelte';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { useHomeLobbyPage } from '#lib/routes/home/useHomeLobbyPage.svelte';
    import { playWindows } from '#lib/config/playWindows.js';

    let { data } = $props();
    const page = useHomeLobbyPage(untrack(() => data.user?.displayName ?? null));

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'warfront',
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
    <title>Warfront</title>
</svelte:head>

{#if page.showNameInput}
    <div class="name-entry-screen">
        <NameInput
            onsubmit={page.handleNameSubmitFromInput}
            title="Enter Your Callsign"
            showBackToGames={true}
        />
    </div>
{:else}
    <div class="page">
        {#if page.currentView === 'home'}
            <PlatformAuthChip
                user={data.user}
                signInUrl={data.signInUrl}
                accountProfileUrl={data.accountProfileUrl}
            />
            <Home
                openGamesCount={page.games.length}
                onPlayLobby={page.goLobby}
                onConfigureNewGame={page.goConfigure}
                onHowToPlay={page.openInstructions}
                playWindowSchedule={playWindows}
            />
        {:else if page.currentView === 'configure'}
            <GameConfiguration onBackHome={page.goHome} onGameCreated={page.handleGameCreated} />
        {:else if page.currentView === 'lobby'}
            <Lobby
                gameTitle="Warfront"
                maxPlayers={WARFRONT_CONSTANTS.MAX_PLAYERS}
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
                onbackHome={page.goHome}
                onhowToPlay={page.openInstructions}
                playWindowSchedule={playWindows}
            />
        {/if}
    </div>
{/if}

{#if page.showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Warfront"
        userName={page.playerName}
        version={VERSION}
        oncomplete={page.closeInstructions}
    />
{/if}

<style>
    .name-entry-screen {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: linear-gradient(135deg, var(--bg-lobby-overlay) 0%, var(--bg-lobby) 100%);
    }

    .page {
        min-height: 100vh;
    }
</style>
