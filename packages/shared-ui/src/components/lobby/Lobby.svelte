<script lang="ts">
    import type { JoinMode } from '../../lobby/types';
    import type { Snippet } from 'svelte';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
    import type { LobbyGameRow, LobbyGamesManagerLike } from '../../lobby/types';
    import Button from '../ui/Button.svelte';
    import BackToGamesLink from '../ui/BackToGamesLink.svelte';
    import NameInput from '../ui/NameInput.svelte';
    import Spinner from '../ui/Spinner.svelte';
    import EditablePlayerName from './EditablePlayerName.svelte';
    import OpenGameRow from './OpenGameRow.svelte';
    import PlayWindowBanner from '../playWindows/PlayWindowBanner.svelte';
    import { playPath } from '../../utils/playPath';

    interface Props {
        gameTitle: string;
        maxPlayers?: number;
        playerName: string;
        showNameInput: boolean;
        games: LobbyGameRow[];
        loading: boolean;
        error: string | null;
        wsConnected?: boolean;
        gamesManager?: LobbyGamesManagerLike;
        onNameSubmit: (name: string) => void;
        onNameChange: (name: string) => void;
        onJoinGame?: (gameId: string, slotIndex: number) => void | Promise<void>;
        onRetry?: () => void;
        useGameCard?: boolean;
        gameCardSlot?: Snippet<[LobbyGameRow]>;
        onbackHome?: () => void;
        onhowToPlay?: () => void;
        /** Override the per-slot header label inside each game row. Defaults to "Player {slotIndex + 1}". */
        slotLabel?: (slotIndex: number) => string;
        /** 'single' joins immediately; 'slots' opens the waiting room to choose a seat. */
        joinMode?: JoinMode;
        onChooseSeat?: (gameId: string) => void;
        onCreateGame?: () => void;
        /** Subtitle suffix after the player name. */
        joinPrompt?: string;
        /** Loading copy while a join request is in flight. */
        getJoiningLoadingText?: (game: LobbyGameRow) => string;
        /** When set, shows the next scheduled peak-play window in the lobby. */
        playWindowSchedule?: PlayWindowSchedule;
    }

    let {
        gameTitle,
        maxPlayers = 4,
        playerName,
        showNameInput,
        games,
        loading,
        error,
        wsConnected,
        gamesManager,
        onNameSubmit,
        onNameChange,
        onJoinGame,
        onRetry,
        useGameCard = false,
        gameCardSlot,
        onbackHome,
        onhowToPlay,
        slotLabel,
        joinMode = 'single',
        joinPrompt = 'choose a game to join',
        onChooseSeat,
        onCreateGame,
        getJoiningLoadingText,
        playWindowSchedule
    }: Props = $props();

    let joiningGameId = $state<string | null>(null);
    let pendingJoinGameId = $state<string | null>(null);
    let pendingCreate = $state(false);
    const disconnected = $derived(wsConnected === false && !loading);
    const needsName = $derived(!playerName.trim());

    $effect(() => {
        const store = gamesManager?.joiningGameId;
        if (!store) {
            joiningGameId = null;
            return;
        }
        return store.subscribe(value => {
            joiningGameId = value;
        });
    });

    let joiningGame = $derived(games.find(game => game.gameId === joiningGameId) ?? null);
    let joiningText = $derived(joiningGame ? (getJoiningLoadingText?.(joiningGame) ?? 'Joining…') : 'Joining…');

    function handleBackHome() {
        onbackHome?.();
    }

    function handleHowToPlay() {
        onhowToPlay?.();
    }

    function chooseSeat(gameId: string) {
        if (onChooseSeat) {
            onChooseSeat(gameId);
            return;
        }
        window.location.assign(playPath(gameId));
    }

    function requestJoin(gameId: string) {
        if (needsName) {
            pendingJoinGameId = gameId;
            return;
        }
        void gamesManager?.joinGame?.(gameId);
    }

    function requestCreate() {
        if (!onCreateGame) return;
        if (needsName) {
            pendingCreate = true;
            return;
        }
        onCreateGame();
    }

    function handleLobbyNameSubmit(name: string) {
        onNameChange(name);
        const joinId = pendingJoinGameId;
        const create = pendingCreate;
        pendingJoinGameId = null;
        pendingCreate = false;
        if (joinId) void gamesManager?.joinGame?.(joinId);
        else if (create) onCreateGame?.();
    }
</script>

<div class="lobby-overlay">
    {#if showNameInput || pendingJoinGameId || pendingCreate}
        <BackToGamesLink variant="overlay" />
        <NameInput
            value={playerName}
            onsubmit={({ name }) => handleLobbyNameSubmit(name)}
            autofocus={true}
            placeholder="Player name..."
            title={pendingCreate ? 'Enter your name to create a game' : 'Enter your name to join'}
        />
    {:else}
        <div class="lobby-container" data-testid="lobby-screen">
            <header>
                <h1>{gameTitle} Lobby</h1>
                <p class="subtitle">
                    {#if playerName.trim()}
                        <EditablePlayerName {playerName} {onNameChange} />, {joinPrompt}
                    {:else}
                        Browse open games, then enter a name to join.
                    {/if}
                </p>
            </header>

            {#if playWindowSchedule}
                <PlayWindowBanner schedule={playWindowSchedule} variant="lobby" />
            {/if}

            <div class="content">
                {#if error || disconnected}
                    <div class="error" role="alert">
                        {error ?? 'Live updates disconnected. Reconnecting…'}
                        {#if onRetry}
                            <Button variant="secondary" size="sm" onclick={onRetry}>Retry</Button>
                        {/if}
                    </div>
                {/if}

                {#if loading}
                    <div class="loading">Loading games...</div>
                {:else if games.length > 0}
                    <div class="games-list">
                        <div class="games-section-header">
                            <span class="games-label">Open Games</span>
                            <span class="games-count">{games.length}</span>
                        </div>
                        {#if useGameCard && gameCardSlot}
                            {#each games as game (game.gameId)}
                                {@render gameCardSlot(game)}
                            {/each}
                        {:else if gamesManager}
                            {#each games as game (game.gameId)}
                                <OpenGameRow
                                    {game}
                                    {gamesManager}
                                    {maxPlayers}
                                    {slotLabel}
                                    {joinMode}
                                    onChooseSeat={chooseSeat}
                                    onJoinRequest={requestJoin}
                                    joining={joiningGameId === game.gameId}
                                    joiningLabel={getJoiningLoadingText?.(game) ?? 'Joining…'}
                                />
                            {/each}
                        {:else}
                            <!-- Fallback: render games without manager (for simple list) -->
                            {#each games as game (game.gameId)}
                                <div class="game-item">
                                    <span>{game.roomCode ?? 'Open room'}</span>
                                    <span>{game.playerCount}/{game.maxPlayers} players</span>
                                </div>
                            {/each}
                        {/if}
                    </div>
                {:else if !error && !disconnected}
                    <div class="no-games">
                        <p class="no-games-title">No games available</p>
                        <p class="no-games-subtitle">No open games right now.</p>
                        {#if onCreateGame}
                            <Button variant="primary" onclick={requestCreate}>Create game</Button>
                        {/if}
                    </div>
                {/if}
            </div>

            <footer>
                <div class="footer-buttons">
                    <Button variant="ghost" size="sm" onclick={handleBackHome}>Home</Button>
                    {#if onCreateGame}
                        <Button variant="primary" size="sm" onclick={requestCreate}>Create game</Button>
                    {/if}
                    <Button variant="ghost" size="sm" onclick={handleHowToPlay}>How to play</Button>
                </div>
            </footer>

            {#if joiningGameId}
                <div class="joining-overlay" data-testid="lobby-joining-overlay" role="status" aria-live="polite">
                    <Spinner size="lg" text={joiningText} />
                </div>
            {/if}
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
        background: linear-gradient(135deg, var(--bg-lobby-overlay) 0%, var(--bg-lobby) 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        padding: 1rem;
    }

    .lobby-container {
        position: relative;
        background: linear-gradient(145deg, var(--bg-lobby-card), var(--bg-lobby-card-end));
        border: 1px solid rgba(59, 130, 246, 0.28);
        border-radius: 16px;
        width: 100%;
        max-width: 600px;
        max-height: 80vh;
        overflow-y: auto;
        color: var(--text-primary);
    }

    .joining-overlay {
        position: absolute;
        inset: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.5rem;
        border-radius: inherit;
        background: rgba(15, 23, 42, 0.78);
        backdrop-filter: blur(2px);
    }

    header {
        text-align: center;
        padding: 1.5rem;
        border-bottom: 1px solid var(--border-medium);
    }

    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: var(--game-accent-soft);
    }

    .subtitle {
        margin: 0.5rem 0 0;
        color: var(--text-tertiary);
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

    .games-section-header {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        margin-bottom: 0.875rem;
    }

    .games-label {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--text-tertiary);
    }

    .games-count {
        background: rgba(59, 130, 246, 0.15);
        color: var(--game-accent-soft);
        border: 1px solid rgba(59, 130, 246, 0.3);
        border-radius: 12px;
        padding: 0.12rem 0.55rem;
        font-size: 0.7rem;
        font-weight: 700;
    }

    .error {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid var(--color-error);
        padding: 0.75rem;
        border-radius: 8px;
        color: #fca5a5;
        margin-bottom: 1rem;
    }

    .loading {
        text-align: center;
        color: var(--text-tertiary);
        padding: 2rem;
    }

    .no-games {
        text-align: center;
        padding: 2rem;
    }

    .no-games-title {
        font-size: 1.25rem;
        font-weight: 600;
        color: var(--text-primary);
        margin: 0 0 0.5rem;
    }

    .no-games-subtitle {
        color: var(--text-tertiary);
        margin: 0;
    }

    .games-list {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    footer {
        padding: 1.5rem;
        border-top: 1px solid var(--border-medium);
    }

    .footer-buttons {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
    }
</style>
