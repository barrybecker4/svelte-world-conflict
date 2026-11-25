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
    import { GameApiClient, type CreateGameSeat } from '#lib/client/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/client/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/content/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import GameConfiguration from '#lib/components/config/GameConfiguration.svelte';
    import type { GameOptions } from '#lib/game/types.js';

    let { data } = $props();

    const GAME_IDENTIFIER = 'code-cracker';
    const storage = createClientStorage({ prefix: 'cc_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager(),
        platformDisplayName: untrack(() => data.user?.displayName)
    });

    let showInstructionsModal = $state(false);
    let configuring = $state(false);
    let createBusy = $state(false);
    let createError = $state<string | null>(null);

    async function handleCreate(
        seats: CreateGameSeat[],
        masterSlotIndex: number,
        options: GameOptions
    ) {
        createBusy = true;
        createError = null;
        try {
            const result = await GameApiClient.createGame(seats, masterSlotIndex, options);
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            createError = e instanceof Error ? e.message : 'Failed to create game';
        } finally {
            createBusy = false;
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
        gameTitle="Code Cracker"
        subtitle="One Master. Many Guessers."
        userName={lobby.playerName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

{#if lobby.view === 'name'}
    <div class="name-screen">
        <NameGateScreen
            gameTitle="Code Cracker"
            bind:playerName={lobby.playerName}
            onsubmit={lobby.handleNameSubmit}
        />
    </div>
{:else if configuring}
    <GameConfiguration
        playerName={lobby.playerName}
        onPlayerNameChange={lobby.handleNameChange}
        busy={createBusy}
        error={createError}
        onBack={() => (configuring = false)}
        onCreate={handleCreate}
    />
{:else if lobby.view === 'home'}
    <PlatformAuthChip
        user={data.user}
        signInUrl={data.signInUrl}
        accountProfileUrl={data.accountProfileUrl}
    />
    <Home
        gameTitle="Code Cracker"
        tagline="Crack the pattern. Race the room."
        titleGradient={['#06b6d4', '#a5f3fc']}
        backgroundImageSrc="/images/code-cracker-home-bg.png"
        backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(8, 51, 68, 0.45))"
        openGamesCount={lobby.games.length}
        onPlayLobby={lobby.goToLobby}
        onConfigureNewGame={() => (configuring = true)}
        onHowToPlay={() => (showInstructionsModal = true)}
        onJoin={handleJoinByGameId}
    />
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>Code Cracker Lobby</h1>
            <Button variant="primary" onclick={() => (configuring = true)}>Create Game</Button>
            <Button variant="ghost" onclick={lobby.goHome}>Back</Button>
        </div>
        <Lobby
            gameTitle="Code Cracker"
            maxPlayers={12}
            playerName={lobby.playerName}
            showNameInput={lobby.showNameInput}
            games={lobby.games}
            loading={lobby.loading}
            error={lobby.error}
            wsConnected={lobby.wsConnected}
            gamesManager={lobby.gamesManager ?? undefined}
            joinMode="single"
            onNameSubmit={lobby.handleNameSubmit}
            onNameChange={lobby.handleNameChange}
            onRetry={() => lobby.gamesManager?.loadOpenGames()}
            onbackHome={lobby.goHome}
            onhowToPlay={() => (showInstructionsModal = true)}
        />
    </div>
{/if}

<style>
    .name-screen,
    .lobby-page {
        min-height: 100vh;
        padding: 1rem;
    }
    .lobby-header {
        display: flex;
        gap: 0.75rem;
        align-items: center;
        flex-wrap: wrap;
        margin-bottom: 1rem;
    }
</style>
