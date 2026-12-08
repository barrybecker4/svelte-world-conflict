<script lang="ts">
    import { untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        Lobby,
        Home,
        GameInstructionsModal,
        Button,
        useLobbyHomePage,
        NameGateScreen,
        PlatformAuthChip
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';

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

    async function handleCreateGame() {
        if (!lobby.playerName.trim()) return;
        lobby.error = null;
        try {
            const result = await GameApiClient.createGame(lobby.playerName);
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            lobby.error = e instanceof Error ? e.message : 'Failed to create game';
        }
    }

    async function handleJoinByGameId(gameId: string) {
        if (!lobby.playerName.trim() || !gameId.trim()) return;
        lobby.error = null;
        try {
            const result = await GameApiClient.joinGame(gameId.trim(), lobby.playerName);
            storage.saveGameCreator(gameId.trim(), {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${gameId.trim()}`);
        } catch (e) {
            lobby.error = e instanceof Error ? e.message : 'Failed to join game';
        }
    }
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Q-Day"
        subtitle="Toy post-quantum signatures"
        userName={lobby.playerName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

{#if lobby.view === 'name'}
    <div class="name-screen">
        <NameGateScreen gameTitle="Q-Day" bind:playerName={lobby.playerName} onsubmit={lobby.handleNameSubmit} />
    </div>
{:else if lobby.view === 'home'}
    <div class="top-links">
        <a class="lab-link" href="/campaign" data-testid="home-campaign-link">Campaign</a>
        <a class="lab-link lab-link-secondary" href="/practice" data-testid="home-practice-link">Practice</a>
        <a class="lab-link lab-link-secondary" href="/lab" data-testid="home-lab-link">Lab</a>
    </div>
    <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
    <Home
        gameTitle="Q-Day"
        tagline="Learn post-quantum signatures before the quantum clock runs out"
        titleGradient={['#5eead4', '#14b8a6']}
        openGamesCount={lobby.games.length}
        onPlayLobby={lobby.goToLobby}
        onConfigureNewGame={handleCreateGame}
        onHowToPlay={() => (showInstructionsModal = true)}
        onJoin={handleJoinByGameId}
    />
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>Q-Day Lobby</h1>
            <a class="lab-link-inline" href="/campaign" data-testid="lobby-campaign-link">Campaign</a>
            <a class="lab-link-inline" href="/lab" data-testid="lobby-lab-link">Lab</a>
            <Button variant="primary" onclick={handleCreateGame}>Create Game</Button>
            <Button variant="ghost" onclick={lobby.goHome}>Back</Button>
        </div>
        <Lobby
            gameTitle="Q-Day"
            maxPlayers={4}
            playerName={lobby.playerName}
            showNameInput={lobby.showNameInput}
            games={lobby.games}
            loading={lobby.loading}
            error={lobby.error}
            wsConnected={lobby.wsConnected}
            gamesManager={lobby.gamesManager ?? undefined}
            onNameSubmit={lobby.handleNameSubmit}
            onNameChange={lobby.handleNameChange}
            onRetry={() => lobby.gamesManager?.loadOpenGames()}
            onbackHome={lobby.goHome}
        />
    </div>
{/if}

<style>
    .top-links {
        position: fixed;
        top: 1rem;
        left: 1rem;
        z-index: 20;
        display: flex;
        gap: 0.4rem;
    }
    .lab-link {
        min-height: 44px;
        min-width: 44px;
        padding: 0.4rem 0.75rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: color-mix(in srgb, #0f172a 85%, transparent);
        color: var(--game-accent-200);
        font-weight: 700;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        touch-action: manipulation;
    }
    .lab-link-secondary {
        border-color: #475569;
        color: #cbd5e1;
    }
    .lab-link:focus-visible,
    .lab-link-inline:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .lab-link-inline {
        color: var(--game-accent-300);
        font-weight: 700;
        text-decoration: none;
        min-height: 44px;
        display: inline-flex;
        align-items: center;
        padding: 0 0.5rem;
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
