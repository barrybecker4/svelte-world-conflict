<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { NameInput, EditablePlayerName, OpenGameRow } from 'shared-ui';
    import type { Snippet } from 'svelte';

    interface OpenGame {
        gameId: string;
        creator?: string;
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
        players?: Array<{ slotIndex: number; name: string }>;
        playerSlots?: Array<{ type: string; slotIndex: number }>;
        settings?: any;
        pendingConfiguration?: any;
        gameType?: string;
        timeRemaining?: number;
        [key: string]: any; // Allow additional properties
    }

    interface OpenGamesManager {
        games: { subscribe: (callback: (value: OpenGame[]) => void) => () => void };
        loading: { subscribe: (callback: (value: boolean) => void) => () => void };
        error: { subscribe: (callback: (value: string | null) => void) => () => void };
        wsConnected?: { subscribe: (callback: (value: boolean) => void) => () => void };
        getSlotInfo: (game: any, slotIndex: number) => any;
        joinGameInSlot: (gameId: string, slotIndex: number) => void | Promise<void>;
        loadOpenGames?: () => void | Promise<void>;
        destroy?: () => void;
    }

    interface Props {
        gameTitle: string;
        maxPlayers?: number;
        playerName: string;
        showNameInput: boolean;
        games: OpenGame[];
        loading: boolean;
        error: string | null;
        wsConnected?: boolean;
        gamesManager?: OpenGamesManager;
        onNameSubmit: (name: string) => void;
        onNameChange: (name: string) => void;
        onJoinGame?: (gameId: string, slotIndex: number) => void | Promise<void>;
        onRetry?: () => void;
        useGameCard?: boolean;
        gameCardSlot?: Snippet<[OpenGame]>;
        onnewGame?: () => void;
        onbackHome?: () => void;
        onhowToPlay?: () => void;
    }

    let {
        gameTitle,
        maxPlayers = 4,
        playerName,
        showNameInput,
        games,
        loading,
        error,
        wsConnected = false,
        gamesManager,
        onNameSubmit,
        onNameChange,
        onJoinGame,
        onRetry,
        useGameCard = false,
        gameCardSlot,
        onnewGame,
        onbackHome,
        onhowToPlay
    }: Props = $props();

    const dispatch = createEventDispatcher();

    function handleNameSubmit(event: CustomEvent<{ name: string }>) {
        onNameSubmit(event.detail.name);
    }

    function handleNewGame() {
        onnewGame?.() || dispatch('newGame');
    }

    function handleBackHome() {
        onbackHome?.() || dispatch('backHome');
    }

    function handleHowToPlay() {
        onhowToPlay?.() || dispatch('howToPlay');
    }

    function handleRetry() {
        onRetry?.() || gamesManager?.loadOpenGames?.();
    }

    async function handleGameJoin(event: CustomEvent<{ gameId: string; slotIndex: number }>) {
        if (onJoinGame) {
            await onJoinGame(event.detail.gameId, event.detail.slotIndex);
        }
    }
</script>

<div class="lobby-overlay">
    {#if showNameInput}
        <NameInput
            value={playerName}
            on:submit={handleNameSubmit}
            autofocus={true}
            placeholder="Player name..."
        />
    {:else}
        <div class="lobby-container">
            <header>
                <div class="nav-row">
                    <button class="nav-btn" type="button" onclick={handleBackHome}>Home</button>
                    <button class="nav-btn" type="button" onclick={handleHowToPlay}>How to play</button>
                </div>
                <h1>{gameTitle} Lobby</h1>
                <p class="subtitle">
                    <EditablePlayerName
                        {playerName}
                        onNameChange={onNameChange}
                    />, select a game to join or create a new one
                </p>
            </header>

            <div class="content">
                {#if error}
                    <div class="error">{error}</div>
                {/if}

                {#if loading}
                    <div class="loading">Loading games...</div>
                {:else if games.length > 0}
                    <div class="games-list">
                        <h3>Open Games ({games.length})</h3>
                        {#if useGameCard && gameCardSlot}
                            {#each games as game (game.gameId)}
                                {@render gameCardSlot(game)}
                            {/each}
                        {:else if gamesManager}
                            {#each games as game (game.gameId)}
                                <OpenGameRow game={game as any} gamesManager={gamesManager as any} {maxPlayers} />
                            {/each}
                        {:else}
                            <!-- Fallback: render games without manager (for simple list) -->
                            {#each games as game (game.gameId)}
                                <div class="game-item">
                                    <span>Game: {game.gameId}</span>
                                    <span>{game.playerCount}/{game.maxPlayers} players</span>
                                </div>
                            {/each}
                        {/if}
                    </div>
                {:else}
                    <div class="no-games">
                        <p class="no-games-title">No games available</p>
                        <p class="no-games-subtitle">Waiting for open games... Create one to get started!</p>
                    </div>
                {/if}
            </div>

            <footer>
                <button class="new-game-btn" onclick={handleNewGame}>
                    Configure New Game
                </button>
            </footer>
        </div>
    {/if}
</div>

<style>
    .lobby-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        padding: 1rem;
    }

    .lobby-container {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        width: 100%;
        max-width: 600px;
        max-height: 80vh;
        overflow-y: auto;
        color: #e5e7eb;
    }

    header {
        text-align: center;
        padding: 3.25rem 1.5rem 1.5rem;
        border-bottom: 1px solid #374151;
        position: relative;
    }

    .nav-row {
        position: absolute;
        top: 1rem;
        left: 1rem;
        right: 1rem;
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
    }

    .nav-btn {
        padding: 0.5rem 0.75rem;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 10px;
        color: #cbd5e1;
        font-size: 0.85rem;
        cursor: pointer;
        transition: all 0.2s;
    }

    .nav-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(96, 165, 250, 0.6);
        color: #fff;
    }

    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: #a78bfa;
    }

    .subtitle {
        margin: 0.5rem 0 0;
        color: #9ca3af;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 0.25rem;
    }

    .content {
        padding: 1.5rem;
        min-height: 200px;
    }

    h3 {
        margin: 0 0 1rem;
        color: #e5e7eb;
    }

    .error {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid #ef4444;
        padding: 0.75rem;
        border-radius: 8px;
        color: #fca5a5;
        margin-bottom: 1rem;
    }

    .loading {
        text-align: center;
        color: #9ca3af;
        padding: 2rem;
    }

    .no-games {
        text-align: center;
        padding: 2rem;
    }

    .no-games-title {
        font-size: 1.25rem;
        font-weight: 600;
        color: #e5e7eb;
        margin: 0 0 0.5rem;
    }

    .no-games-subtitle {
        color: #9ca3af;
        margin: 0;
    }

    .games-list {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    footer {
        padding: 1.5rem;
        border-top: 1px solid #374151;
        text-align: center;
    }

    .new-game-btn {
        padding: 0.75rem 2rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        font-size: 1rem;
        cursor: pointer;
    }

    .new-game-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }
</style>
