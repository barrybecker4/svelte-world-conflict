<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { Lobby, useLobbyWebSocket, Home, GameInstructionsModal, Panel, Button } from 'shared-ui';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';
    import { MAX_PLAYERS, MIN_PLAYERS } from '$lib/game/constants';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { OpenGamesManager, type OpenGameDisplay } from '$lib/OpenGamesManager';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { VERSION } from '$lib/version';
    import type { Difficulty } from '$lib/game/types';

    const storage = createClientStorage({ prefix: 'fermi_' });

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

    let difficulty = $state<Difficulty>('medium');
    let totalRounds = $state(5);
    let maxPlayers = $state(1);

    let unsub: (() => void)[] = [];

    useLobbyWebSocket({
        config: WEBSOCKET_CONFIG,
        gameIdentifier: 'fermi-showdown',
        onUpdate: message => gamesManager?.handleLobbyUpdate(message),
        enabled: () => view === 'lobby' && !!gamesManager,
        onConnectionChange: connected => {
            if (gamesManager) gamesManager.wsConnected.set(connected);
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
        unsub.forEach(f => f());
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

    async function createAndGo(opts?: { maxPlayers?: number; difficulty?: Difficulty; totalRounds?: number }) {
        if (!playerName.trim()) return;
        error = null;
        const resolvedMax = clampHumanPlayers(opts?.maxPlayers ?? maxPlayers);
        maxPlayers = resolvedMax;
        try {
            const result = await GameApiClient.createGame(playerName, {
                maxPlayers: resolvedMax,
                difficulty: opts?.difficulty ?? difficulty,
                totalRounds: opts?.totalRounds ?? totalRounds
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

    function clampHumanPlayers(n: number): number {
        return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.trunc(n)));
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
        gameTitle="Fermi Estimate Showdown"
        subtitle="Calibration party game"
        userName={playerName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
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
                    Set how many humans can join this table (minimum one, including you). One seat starts a solo
                    practice game immediately. There are no AI players.
                </p>
                <div class="dialog-fields">
                    <label>
                        Human player seats
                        <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
                    </label>
                    <label>
                        Difficulty
                        <select bind:value={difficulty}>
                            <option value="easy">Easy</option>
                            <option value="medium">Medium</option>
                            <option value="hard">Hard</option>
                        </select>
                    </label>
                    <label>
                        Rounds
                        <input type="number" min="1" max="15" bind:value={totalRounds} />
                    </label>
                </div>
                {#if error}
                    <p class="dialog-err">{error}</p>
                {/if}
                <div class="dialog-actions">
                    <Button variant="ghost" onclick={() => (showNewGameDialog = false)}>Cancel</Button>
                    <Button variant="primary" onclick={() => createAndGo()}>Create game</Button>
                </div>
            </Panel>
        </div>
    </div>
{/if}

{#if view === 'name'}
    <div class="name-screen">
        <h1>Fermi Estimate Showdown</h1>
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
    </div>
{:else if view === 'home'}
    <Home
        gameTitle="Fermi Estimate Showdown"
        tagline="Order-of-magnitude reasoning with honest uncertainty"
        titleGradient={['#22d3ee', '#a78bfa']}
        backgroundImageSrc="/images/fermi-home-bg.png"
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
{:else}
    <div class="lobby-page">
        <div class="lobby-header">
            <h1>Fermi lobby</h1>
            <Button variant="ghost" onclick={() => (view = 'home')}>Back</Button>
        </div>
        <div class="create-panel">
            <h2>New game options</h2>
            <div class="row">
                <label>
                    Difficulty
                    <select bind:value={difficulty}>
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                    </select>
                </label>
                <label>
                    Rounds
                    <input type="number" min="1" max="15" bind:value={totalRounds} />
                </label>
                <label>
                    Human player seats
                    <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
                </label>
            </div>
            <Button variant="primary" onclick={() => createAndGo()}>Create game</Button>
        </div>
        <Lobby
            gameTitle="Fermi Estimate Showdown"
            maxPlayers={12}
            {playerName}
            {showNameInput}
            {games}
            {loading}
            {error}
            {wsConnected}
            gamesManager={gamesManager ?? undefined}
            joinMode="single"
            joinPrompt="join an open game"
            onNameSubmit={handleNameSubmit}
            onNameChange={handleNameChange}
            onRetry={() => gamesManager?.loadOpenGames()}
            onbackHome={() => (view = 'home')}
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
    .create-panel {
        background: #18181b;
        border: 1px solid #3f3f46;
        border-radius: 0.75rem;
        padding: 1rem;
        margin-bottom: 1.5rem;
        max-width: 40rem;
    }
    .create-panel h2 {
        margin: 0 0 0.75rem;
        font-size: 1rem;
        color: #e4e4e7;
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
        margin-bottom: 1rem;
        align-items: flex-end;
    }
    .row label {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.8rem;
        color: #a1a1aa;
    }
    .row select,
    .row input[type='number'] {
        padding: 0.35rem 0.5rem;
        border-radius: 0.375rem;
        border: 1px solid #52525b;
        background: #27272a;
        color: #fafafa;
    }

    .dialog-backdrop {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: rgba(0, 0, 0, 0.55);
    }
    .dialog-wrap {
        width: min(22rem, 100%);
    }
    :global(.new-game-panel) {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .dialog-title {
        margin: 0;
        font-size: 1.15rem;
        color: #fafafa;
    }
    .dialog-hint {
        margin: 0;
        font-size: 0.8rem;
        line-height: 1.4;
        color: #a1a1aa;
    }
    .dialog-fields {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .dialog-fields label {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.8rem;
        color: #a1a1aa;
    }
    .dialog-fields input,
    .dialog-fields select {
        padding: 0.4rem 0.5rem;
        border-radius: 0.375rem;
        border: 1px solid #52525b;
        background: #27272a;
        color: #fafafa;
    }
    .dialog-err {
        margin: 0;
        font-size: 0.85rem;
        color: #f87171;
    }
    .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-top: 0.25rem;
    }
</style>
