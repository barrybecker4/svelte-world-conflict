<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { Lobby, useLobbyWebSocket, Home, GameInstructionsModal, Panel, Button } from 'shared-ui';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';
    import {
        BOARD_SIZES,
        DEFAULT_BOARD_SIZE,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_ROUND_DURATION_MINUTES,
        MAX_PLAYERS,
        MAX_ROUND_DURATION_MINUTES,
        MIN_PLAYERS,
        MIN_ROUND_DURATION_MINUTES,
        type BoardSize
    } from '$lib/game/constants';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { OpenGamesManager, type OpenGameDisplay } from '$lib/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import {
        GAME_HOME_TAGLINE,
        GAME_IDENTIFIER,
        GAME_INSTRUCTIONS_SUBTITLE,
        GAME_TITLE
    } from '$lib/config/gameBranding';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';

    const storage = createClientStorage({ prefix: 'boggle_' });

    type View = 'name' | 'home' | 'lobby';

    let view = $state<View>('name');
    let showNameInput = $state(true);
    let playerName = $state('');
    let gamesManager = $state<OpenGamesManager | null>(null);
    let games = $state<OpenGameDisplay[]>([]);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let showInstructionsModal = $state(false);
    let showNewGameDialog = $state(false);
    let showStats = $state(false);

    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let roundDurationMinutes = $state(DEFAULT_ROUND_DURATION_MINUTES);
    let boardSize = $state<BoardSize>(DEFAULT_BOARD_SIZE);

    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: GAME_IDENTIFIER,
        onUpdate: message => gamesManager?.handleLobbyUpdate(message),
        enabled: () => view === 'lobby' && !!gamesManager,
        onConnectionChange: connected => {
            if (gamesManager) gamesManager.wsConnected.set(connected);
        }
    });

    $effect(() => {
        if (view === 'lobby' && gamesManager) {
            void gamesManager.loadOpenGames();
        }
    });

    function initGamesManager() {
        if (gamesManager) return;
        gamesManager = new OpenGamesManager();
        unsub = [
            gamesManager.games.subscribe(v => (games = v)),
            gamesManager.loading.subscribe(v => (loading = v)),
            gamesManager.error.subscribe(v => (error = v)),
            gamesManager.wsConnected.subscribe(v => (wsConnected = v))
        ];
    }

    onMount(() => {
        const name = storage.loadPlayerName();
        if (name?.trim()) {
            playerName = name.trim();
            showNameInput = false;
            view = 'home';
            initGamesManager();
        }
    });

    onDestroy(() => {
        unsub.forEach(f => f());
        gamesManager?.destroy();
    });

    function handleNameSubmit(name: string) {
        playerName = name.trim();
        storage.savePlayerName(name);
        showNameInput = false;
        view = 'home';
        initGamesManager();
    }

    function handleNameChange(name: string) {
        playerName = name;
        storage.savePlayerName(name);
    }

    function goToLobby() {
        view = 'lobby';
        initGamesManager();
    }

    function clampHumanPlayers(n: number): number {
        return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.trunc(n)));
    }

    function clampMinutes(n: number): number {
        return Math.min(MAX_ROUND_DURATION_MINUTES, Math.max(MIN_ROUND_DURATION_MINUTES, Math.trunc(n)));
    }

    async function createAndGo() {
        if (!playerName.trim()) return;
        error = null;
        const resolvedMax = clampHumanPlayers(maxPlayers);
        const resolvedMinutes = clampMinutes(roundDurationMinutes);
        maxPlayers = resolvedMax;
        roundDurationMinutes = resolvedMinutes;
        try {
            const result = await GameApiClient.createGame(playerName, {
                maxPlayers: resolvedMax,
                roundDurationMinutes: resolvedMinutes,
                boardSize
            });
            showNewGameDialog = false;
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to create game';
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

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        userName={playerName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}

{#if showNewGameDialog && view === 'home'}
    <div
        class="dialog-backdrop"
        role="presentation"
        onclick={() => (showNewGameDialog = false)}
        onkeydown={e => {
            if (e.key === 'Escape') showNewGameDialog = false;
        }}
    >
        <div
            class="dialog-wrap"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-game-title"
            tabindex="-1"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
        >
            <Panel variant="dark" size="md" customClass="new-game-panel">
                <h2 id="new-game-title" class="dialog-title">Configure new game</h2>
                <p class="dialog-hint">
                    Set player seats, board size, and round length. The host can start when ready, or the game
                    auto-starts when all seats are filled.
                </p>
                <div class="dialog-fields">
                    <label>
                        Human player seats
                        <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
                    </label>
                    <label>
                        Board size
                        <select bind:value={boardSize}>
                            {#each BOARD_SIZES as size (size)}
                                <option value={size}>{size}×{size}</option>
                            {/each}
                        </select>
                    </label>
                    <label>
                        Round duration (minutes)
                        <input
                            type="number"
                            min={MIN_ROUND_DURATION_MINUTES}
                            max={MAX_ROUND_DURATION_MINUTES}
                            bind:value={roundDurationMinutes}
                        />
                    </label>
                </div>
                {#if error}
                    <p class="dialog-err">{error}</p>
                {/if}
                <div class="dialog-actions">
                    <Button variant="ghost" onclick={() => (showNewGameDialog = false)}>Cancel</Button>
                    <Button variant="primary" onclick={createAndGo}>Create game</Button>
                </div>
            </Panel>
        </div>
    </div>
{/if}

{#if view === 'name'}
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
                if (input?.value?.trim()) handleNameSubmit(input.value.trim());
            }}
        >
            <input type="text" name="name" placeholder="Player name..." bind:value={playerName} />
            <Button variant="primary" type="submit">Continue</Button>
        </form>
        <LegalFooter compact />
    </div>
{:else if view === 'home'}
    <div class="home-wrap">
        <Home
            gameTitle={GAME_TITLE}
            tagline={GAME_HOME_TAGLINE}
            titleGradient={['#34d399', '#a78bfa']}
            backgroundImageSrc="/images/boggle-home-bg.png"
            backgroundGradient="linear-gradient(135deg, rgba(9, 9, 11, 0.72), rgba(24, 24, 27, 0.48))"
            onPlayLobby={goToLobby}
            onConfigureNewGame={() => {
                error = null;
                showNewGameDialog = true;
            }}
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
        <div class="home-legal">
            <LegalFooter compact />
        </div>
    </div>
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>{GAME_TITLE} lobby</h1>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <div class="create-panel">
            <h2>New game options</h2>
            <div class="row">
                <label>
                    Human player seats
                    <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
                </label>
                <label>
                    Board size
                    <select bind:value={boardSize}>
                        {#each BOARD_SIZES as size (size)}
                            <option value={size}>{size}×{size}</option>
                        {/each}
                    </select>
                </label>
                <label>
                    Round duration (minutes)
                    <input
                        type="number"
                        min={MIN_ROUND_DURATION_MINUTES}
                        max={MAX_ROUND_DURATION_MINUTES}
                        bind:value={roundDurationMinutes}
                    />
                </label>
            </div>
            <Button variant="primary" onclick={createAndGo}>Create game</Button>
        </div>
        <Lobby
            gameTitle={GAME_TITLE}
            maxPlayers={MAX_PLAYERS}
            {playerName}
            showNameInput={showNameInput}
            {games}
            {loading}
            {error}
            {wsConnected}
            gamesManager={gamesManager ?? undefined}
            onNameSubmit={handleNameSubmit}
            onNameChange={handleNameChange}
            onRetry={() => gamesManager?.loadOpenGames()}
            onbackHome={() => (view = 'home')}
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
        background-image:
            linear-gradient(135deg, rgba(9, 9, 11, 0.72), rgba(24, 24, 27, 0.48)),
            url('/images/boggle-home-bg.png');
        background-size: cover;
        background-position: center;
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
        border: 1px solid #3f3f46;
        background: #18181b;
        color: #fafafa;
    }

    .dialog-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 50;
        padding: 1rem;
    }

    .dialog-wrap {
        width: min(100%, 24rem);
    }

    .dialog-title {
        font-size: 1.125rem;
        margin-bottom: 0.5rem;
    }

    .dialog-hint {
        font-size: 0.875rem;
        color: #a1a1aa;
        margin-bottom: 1rem;
    }

    .dialog-fields {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .dialog-fields label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.875rem;
    }

    .dialog-fields input,
    .dialog-fields select {
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #09090b;
        color: #fafafa;
    }

    .dialog-err {
        color: #f87171;
        font-size: 0.875rem;
        margin-top: 0.75rem;
    }

    .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 1rem;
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
        border: 1px solid #3f3f46;
        border-radius: 0.75rem;
        padding: 1rem;
        margin-bottom: 1rem;
        background: #18181b;
    }

    .create-panel h2 {
        margin: 0 0 0.75rem;
        font-size: 1rem;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-bottom: 0.75rem;
    }

    .row label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.875rem;
    }

    .row input,
    .row select {
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #09090b;
        color: #fafafa;
    }
</style>
