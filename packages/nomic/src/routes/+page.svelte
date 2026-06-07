<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { Lobby, useLobbyWebSocket, Home, Button } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { OpenGamesManager, type OpenGameDisplay } from '$lib/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import GameConfigModal from '$lib/components/GameConfigModal.svelte';
    import type { GameRosterSlot } from '$lib/game/initialState';

    const storage = createClientStorage({ prefix: 'nomic_' });

    type View = 'name' | 'home' | 'lobby';

    let view = $state<View>('name');
    let showNameInput = $state(true);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | null>(null);
    let games = $state<OpenGameDisplay[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);

    let gameConfigOpen = $state(false);
    let gameConfigBusy = $state(false);
    let gameConfigError = $state<string | null>(null);

    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'nomic',
        onUpdate: (message) => gamesManager?.handleLobbyUpdate(message),
        enabled: () => view === 'lobby' && !!gamesManager,
        onConnectionChange: (connected) => {
            if (gamesManager) gamesManager.wsConnected.set(connected);
        }
    });

    function initGamesManager() {
        if (gamesManager) return;
        gamesManager = new OpenGamesManager();
        unsub = [
            gamesManager.games.subscribe((v) => (games = v)),
            gamesManager.loading.subscribe((v) => (loading = v)),
            gamesManager.error.subscribe((v) => (error = v)),
            gamesManager.wsConnected.subscribe((v) => (wsConnected = v))
        ];
        gamesManager.loadOpenGames();
    }

    onMount(() => {
        const name = storage.loadPlayerName();
        if (name?.trim()) {
            playerName = name.trim();
            showNameInput = false;
            view = 'home';
        }
    });

    onDestroy(() => {
        unsub.forEach((f) => f());
        gamesManager?.destroy();
    });

    function handleNameSubmit(name: string) {
        playerName = name.trim();
        storage.savePlayerName(name);
        showNameInput = false;
        view = 'home';
    }

    function handleNameChange(name: string) {
        playerName = name;
        storage.savePlayerName(name);
    }

    function goToLobby() {
        view = 'lobby';
        initGamesManager();
    }

    function openGameConfig() {
        if (!playerName.trim()) {
            error = 'Enter your name (from the home or lobby name field) before creating a game.';
            gameConfigError = null;
            return;
        }
        gameConfigError = null;
        gameConfigOpen = true;
    }

    async function createGameWithRoster(roster: GameRosterSlot[]) {
        if (!playerName.trim()) return;
        gameConfigBusy = true;
        gameConfigError = null;
        error = null;
        try {
            const result = await GameApiClient.createGame(playerName, { roster });
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            gameConfigOpen = false;
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            gameConfigError = e instanceof Error ? e.message : 'Failed to create game';
        } finally {
            gameConfigBusy = false;
        }
    }

    async function handleJoinByGameId(gameId: string) {
        if (!playerName.trim() || !gameId.trim()) return;
        error = null;
        try {
            const result = await GameApiClient.joinGame(gameId.trim(), playerName);
            storage.saveGameCreator(gameId.trim(), {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${gameId.trim()}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to join game';
        }
    }
</script>

{#if view === 'name'}
    <div class="name-screen">
        <h1>Nomic</h1>
        <p>Enter your name to continue</p>
        <form
            class="name-form"
            onsubmit={(e) => {
                e.preventDefault();
                const input = (e.currentTarget.elements as HTMLFormControlsCollection).namedItem(
                    'name'
                ) as HTMLInputElement | null;
                if (input?.value?.trim()) handleNameSubmit(input.value.trim());
            }}
        >
            <input type="text" name="name" placeholder="Player name..." bind:value={playerName} />
            <Button variant="primary" type="submit">Continue</Button>
        </form>
    </div>
{:else if view === 'home'}
    <Home
        gameTitle="Nomic"
        tagline="Mutable rules — multiplayer"
        titleGradient={['#a78bfa', '#c4b5fd']}
        backgroundGradient="linear-gradient(135deg, rgba(10, 12, 30, 0.57), rgba(22, 18, 48, 0.43))"
        backgroundImageSrc="/images/nomic-home-bg.png"
        onPlayLobby={goToLobby}
        onConfigureNewGame={openGameConfig}
        onHowToPlay={() => {}}
        onJoin={handleJoinByGameId}
    />
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>Nomic lobby</h1>
            <Button variant="primary" onclick={openGameConfig}>Create game</Button>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <Lobby
            gameTitle="Nomic"
            maxPlayers={12}
            {playerName}
            {showNameInput}
            games={games as never}
            {loading}
            {error}
            {wsConnected}
            gamesManager={(gamesManager ?? undefined) as never}
            onNameSubmit={handleNameSubmit}
            onNameChange={handleNameChange}
            onRetry={() => gamesManager?.loadOpenGames()}
            onbackHome={() => (view = 'home')}
        />
    </div>
{/if}

<GameConfigModal
    open={gameConfigOpen}
    hostName={playerName}
    busy={gameConfigBusy}
    error={gameConfigError}
    onClose={() => {
        if (!gameConfigBusy) gameConfigOpen = false;
    }}
    onConfirm={createGameWithRoster}
/>

<style>
    .name-screen {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 1rem;
    }
    .name-screen h1 {
        margin: 0 0 0.5rem;
        font-size: 1.75rem;
    }
    .name-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: 100%;
        max-width: 280px;
    }
    .name-form input {
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #18181b;
        color: #fafafa;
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
