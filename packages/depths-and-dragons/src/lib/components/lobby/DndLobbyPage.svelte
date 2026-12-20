<script lang="ts">
    import { goto } from '$app/navigation';
    import { Lobby, Button, OpenGameRow, playPath, type LobbyGameRow, type LobbyGamesManagerLike } from 'shared-ui';
    import { difficultyLabel } from '@dnd/game-core/game/difficulty';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import type { OpenGameDisplay } from '#lib/components/lobby/OpenGamesManager.js';

    let {
        playerName,
        showNameInput,
        games,
        loading,
        error,
        wsConnected,
        gamesManager,
        onConfigureNewGame,
        onBackHome,
        onHowToPlay,
        onNameSubmit,
        onNameChange,
        onRetry
    }: {
        playerName: string;
        showNameInput: boolean;
        games: OpenGameDisplay[];
        loading: boolean;
        error: string | null;
        wsConnected: boolean;
        gamesManager: LobbyGamesManagerLike | null;
        onConfigureNewGame: () => void;
        onBackHome: () => void;
        onHowToPlay: () => void;
        onNameSubmit: (name: string) => void;
        onNameChange: (name: string) => void;
        onRetry: () => void;
    } = $props();
</script>

<div class="lobby-page">
    <div class="lobby-header">
        <h1>Open adventures</h1>
        <Button variant="ghost" onclick={onBackHome}>Back</Button>
    </div>
    <div class="lobby-actions">
        <Button variant="primary" onclick={onConfigureNewGame}>Configure new game</Button>
    </div>
    <Lobby
        gameTitle={GAME_TITLE}
        maxPlayers={6}
        {playerName}
        {showNameInput}
        {games}
        {loading}
        {error}
        {wsConnected}
        joinMode="slots"
        gamesManager={gamesManager ?? undefined}
        {onNameSubmit}
        {onNameChange}
        {onRetry}
        onCreateGame={onConfigureNewGame}
        onbackHome={onBackHome}
        onhowToPlay={onHowToPlay}
        slotLabel={() => 'Adventurer'}
        joinPrompt="choose a seat"
        useGameCard={true}
        gameCardSlot={gameCard}
    />
</div>

{#snippet gameCard(game: LobbyGameRow)}
    {@const g = game as OpenGameDisplay}
    <div class="dnd-lobby-game">
        {#if g.scenarioTitle}
            <p class="scenario-line">{g.scenarioTitle}</p>
        {/if}
        {#if g.difficulty}
            <p class="difficulty-line">{difficultyLabel(g.difficulty)}</p>
        {/if}
        {#if gamesManager}
            <OpenGameRow
                game={g}
                {gamesManager}
                maxPlayers={6}
                slotLabel={() => 'Adventurer'}
                joinMode="slots"
                onChooseSeat={gameId => void goto(playPath(gameId))}
            />
        {/if}
    </div>
{/snippet}

<style>
    .lobby-page {
        min-height: 100vh;
        padding: 1rem;
        color: #f5f5f4;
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
        color: #fde68a;
    }
    .lobby-actions {
        margin-bottom: 1.25rem;
    }
    .dnd-lobby-game {
        margin-bottom: 0.5rem;
    }
    .scenario-line {
        margin: 0 0 0.35rem 0.15rem;
        font-size: 0.95rem;
        font-weight: 600;
        color: #fde68a;
    }
    .difficulty-line {
        margin: 0 0 0.35rem 0.15rem;
        font-size: 0.8rem;
        color: #a8a29e;
    }
</style>
