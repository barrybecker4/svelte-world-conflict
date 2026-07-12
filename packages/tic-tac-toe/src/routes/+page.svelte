<script lang="ts">
    import { goto } from '$app/navigation';
    import { Lobby, Home, GameInstructionsModal, Button, useLobbyHomePage } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { OpenGamesManager, type OpenGameDisplay } from '$lib/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';

    const GAME_IDENTIFIER = 'tic-tac-toe';
    const storage = createClientStorage({ prefix: 'ttt_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager()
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
        gameTitle="Tic-Tac-Toe"
        subtitle="Two-player game"
        userName={lobby.playerName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

{#if lobby.view === 'name'}
    <div class="name-screen">
        <h1>Tic-Tac-Toe</h1>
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
            <input
                type="text"
                name="name"
                placeholder="Player name..."
                bind:value={lobby.playerName}
                data-testid="player-name-input"
            />
            <Button variant="primary" type="submit" data-testid="player-name-submit">Continue</Button>
        </form>
    </div>
{:else if lobby.view === 'home'}
    <Home
        gameTitle="Tic-Tac-Toe"
        tagline="Two-player game"
        titleGradient={['#94a3b8', '#cbd5e1']}
        openGamesCount={lobby.games.length}
        onPlayLobby={lobby.goToLobby}
        onConfigureNewGame={handleCreateGame}
        onHowToPlay={() => (showInstructionsModal = true)}
        onJoin={handleJoinByGameId}
    />
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>Tic-Tac-Toe Lobby</h1>
            <Button variant="primary" onclick={handleCreateGame}>Create Game</Button>
            <Button variant="ghost" onclick={lobby.goHome}>Back</Button>
        </div>
        <Lobby
            gameTitle="Tic-Tac-Toe"
            maxPlayers={2}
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
        border: 1px solid #374151;
        background: #1f2937;
        color: #f3f4f6;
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
