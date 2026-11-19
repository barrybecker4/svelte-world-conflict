<script lang="ts">
    import { goto } from '$app/navigation';
    import { useLobbyHomePage, Home, Button } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/components/lobby/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import JoinGameDialog from '#lib/components/lobby/JoinGameDialog.svelte';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import DndInstructionsModal from '#lib/components/modals/DndInstructionsModal.svelte';
    import HostAuthStatus from '#lib/components/lobby/HostAuthStatus.svelte';
    import HomeNameScreen from '#lib/components/lobby/HomeNameScreen.svelte';
    import DndLobbyPage from '#lib/components/lobby/DndLobbyPage.svelte';
    import { resolveHomeNewGameNavigation, resolveJoinByGameIdStatus } from '#lib/client/homeNavigation.js';
    import { getClientErrorMessage, persistSlotClaimAndNavigate } from '#lib/client/game/slotClaimNavigation.js';
    import type { PlayerSetup } from '@dnd/game-core/types';
    import { GAME_HOME_TAGLINE, GAME_IDENTIFIER, GAME_TITLE } from '#lib/config/gameBranding.js';

    const storage = createClientStorage({ prefix: 'dnd_' });

    let { data } = $props();

    let showInstructionsModal = $state(false);
    let showStats = $state(false);
    let showJoinDialog = $state(false);
    let pendingJoinGameId = $state<string | null>(null);
    let pendingJoinSlotIndex = $state<number | null>(null);

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => {
            const manager = new OpenGamesManager();
            manager.onJoinRequested = gameId => {
                pendingJoinGameId = gameId;
                pendingJoinSlotIndex = null;
                showJoinDialog = true;
            };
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

    async function handleJoinByGameId(gameId: string) {
        if (!lobby.playerName.trim() || !gameId.trim()) return;
        lobby.error = null;
        try {
            const game = await GameApiClient.getGameState(gameId.trim());
            const slot = game.players.findIndex(p => !p.name.trim());
            const result = resolveJoinByGameIdStatus(game.status, slot);
            if (result.type === 'goToGame') {
                await goto(`/game/${gameId.trim()}`);
                return;
            }
            if (result.type === 'error') {
                throw new Error(result.message);
            }
            pendingJoinGameId = gameId.trim();
            pendingJoinSlotIndex = result.slotIndex;
            showJoinDialog = true;
        } catch (e) {
            lobby.error = getClientErrorMessage(e, 'Failed to join game');
        }
    }

    function clearPendingJoin() {
        showJoinDialog = false;
        pendingJoinGameId = null;
        pendingJoinSlotIndex = null;
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId) return;
        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex ?? undefined;
        clearPendingJoin();
        lobby.error = null;
        if (!lobby.playerName.trim()) {
            lobby.error = 'Enter your name first';
            return;
        }
        try {
            const result = await GameApiClient.joinGame(gameId, playerSetup, slotIndex, crypto.randomUUID());
            await persistSlotClaimAndNavigate(gameId, result, playerSetup);
        } catch (e) {
            lobby.error = getClientErrorMessage(e, 'Failed to join game');
        }
    }
</script>

<JoinGameDialog isOpen={showJoinDialog} playerName={lobby.playerName} onsubmit={handleJoinDialogSubmit} onclose={clearPendingJoin} />

{#if showInstructionsModal}
    <DndInstructionsModal
        isOpen={showInstructionsModal}
        userName={lobby.playerName || undefined}
        onClose={() => (showInstructionsModal = false)}
    />
{/if}

{#if lobby.view === 'name'}
    <HomeNameScreen bind:playerName={lobby.playerName} onsubmit={lobby.handleNameSubmit} />
{:else if lobby.view === 'home'}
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
        onJoin={handleJoinByGameId}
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
        showNameInput={lobby.showNameInput}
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

<style>
    .home-err {
        text-align: center;
        color: #f87171;
        font-size: 0.85rem;
        margin: -2rem 1rem 2rem;
    }
</style>
