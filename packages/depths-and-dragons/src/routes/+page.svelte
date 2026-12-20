<script lang="ts">
    import { goto } from '$app/navigation';
    import { playPath, useLobbyHomePage, Home, Button, NameInput } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/components/lobby/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import JoinGameDialog from '#lib/components/lobby/JoinGameDialog.svelte';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import DndInstructionsModal from '#lib/components/modals/DndInstructionsModal.svelte';
    import HostAuthStatus from '#lib/components/lobby/HostAuthStatus.svelte';
    import DndLobbyPage from '#lib/components/lobby/DndLobbyPage.svelte';
    import { resolveHomeNewGameNavigation } from '#lib/client/homeNavigation.js';
    import { getClientErrorMessage, persistSlotClaimAndNavigate } from '#lib/client/game/slotClaimNavigation.js';
    import type { PlayerSetup } from '@dnd/game-core/types';
    import { GAME_HOME_TAGLINE, GAME_IDENTIFIER, GAME_TITLE } from '#lib/config/gameBranding.js';

    const storage = createClientStorage({ prefix: 'dnd_' });

    let { data } = $props();

    let showInstructionsModal = $state(false);
    let showStats = $state(false);
    let resolveSetup = $state<((setup: PlayerSetup | null) => void) | null>(null);

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => {
            const manager = new OpenGamesManager();
            manager.onJoinRequested = handleLobbyJoin;
            return manager;
        }
    });

    function goConfigureNewGame() {
        const dest = resolveHomeNewGameNavigation({
            emailVerified: !!data.user?.emailVerified,
            isEntitled: data.isEntitled,
            signInToConfigureUrl: data.signInToConfigureUrl
        });
        if (/^https?:\/\//i.test(dest)) {
            window.location.href = dest;
            return;
        }
        void goto(dest);
    }

    function finishSetup(setup: PlayerSetup | null) {
        resolveSetup?.(setup);
        resolveSetup = null;
    }

    async function joinWithCharacter(gameId: string, slotIndex?: number) {
        const playerSetup = await new Promise<PlayerSetup | null>(resolve => {
            resolveSetup = resolve;
        });
        if (!playerSetup) return;
        const result = await GameApiClient.joinGame(gameId, playerSetup, slotIndex, crypto.randomUUID());
        await persistSlotClaimAndNavigate(gameId, result, playerSetup);
    }

    async function handleLobbyJoin(gameId: string) {
        lobby.error = null;
        if (!lobby.playerName.trim()) {
            lobby.requestName(() => void handleLobbyJoin(gameId));
            return;
        }
        try {
            await joinWithCharacter(gameId);
        } catch (e) {
            lobby.error = getClientErrorMessage(e, 'Failed to join game');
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
    <JoinGameDialog
        isOpen={!!resolveSetup}
        playerName={lobby.playerName}
        onsubmit={finishSetup}
        onclose={() => finishSetup(null)}
    />

    {#if showInstructionsModal}
        <DndInstructionsModal
            isOpen={showInstructionsModal}
            userName={lobby.playerName || undefined}
            onClose={() => (showInstructionsModal = false)}
        />
    {/if}

    {#if lobby.view === 'home'}
        <Home
            gameTitle={GAME_TITLE}
            tagline={GAME_HOME_TAGLINE}
            titleGradient={['#fbbf24', '#b45309']}
            backgroundImageSrc="/images/home-bg.png"
            backgroundGradient="linear-gradient(145deg, rgba(12, 10, 9, 0.53), rgba(28, 25, 23, 0.41))"
            openGamesCount={lobby.games.length}
            onPlayLobby={lobby.goToLobby}
            onConfigureNewGame={goConfigureNewGame}
            onHowToPlay={() => (showInstructionsModal = true)}
        >
            {#snippet statsButton()}
                <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
            {/snippet}

            {#snippet statsModal()}
                <HistoricalStatsModal bind:isOpen={showStats} />
            {/snippet}
        </Home>
        <HostAuthStatus user={data.user} loginPath={data.signInToConfigureUrl} />
        {#if lobby.error}
            <p class="home-err">{lobby.error}</p>
        {/if}
    {:else}
        <DndLobbyPage
            playerName={lobby.playerName}
            showNameInput={false}
            games={lobby.games}
            loading={lobby.loading}
            error={lobby.error}
            wsConnected={lobby.wsConnected}
            gamesManager={lobby.gamesManager}
            onConfigureNewGame={goConfigureNewGame}
            onBackHome={lobby.goHome}
            onHowToPlay={() => (showInstructionsModal = true)}
            onNameSubmit={lobby.handleNameSubmit}
            onNameChange={lobby.handleNameChange}
            onRetry={() => lobby.gamesManager?.loadOpenGames()}
        />
    {/if}
{/if}

<style>
    .name-screen {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
        padding: 1rem;
    }
    .home-err {
        text-align: center;
        color: #f87171;
        font-size: 0.85rem;
        margin: -2rem 1rem 2rem;
    }
</style>
