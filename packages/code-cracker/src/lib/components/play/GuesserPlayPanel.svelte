<script lang="ts">
    import type { ColorIndex, GameRecord, GuesserBoard } from '#lib/game/types.js';
    import GuessStack from '#lib/components/guess-board/GuessStack.svelte';
    import GuessComposer from '#lib/components/guess-board/GuessComposer.svelte';
    import { secondsLeft } from '#lib/client/countdown.js';

    let {
        game,
        phase,
        myBoard,
        guessDraft,
        busy,
        now,
        celebrateCrack,
        winnerName,
        onPegsChange,
        onSubmit
    }: {
        game: GameRecord;
        phase: 'playing' | 'completed';
        myBoard: GuesserBoard | null;
        guessDraft: (ColorIndex | null)[];
        busy: boolean;
        now: number;
        celebrateCrack: boolean;
        winnerName: string;
        onPegsChange: (pegs: (ColorIndex | null)[]) => void;
        onSubmit: (pegs: ColorIndex[]) => void;
    } = $props();
</script>

<div class="guesser-main">
    {#if myBoard}
        {#if phase === 'playing' && (myBoard.status === 'active' || myBoard.status === 'waiting_score')}
            <!-- Stays mounted while waiting so the layout and picker do not jump when the score lands. -->
            <GuessComposer
                positions={game.codeCracker.options.positions}
                numColors={game.codeCracker.options.numColors}
                pegs={guessDraft}
                disabled={!game.codeCracker.secretLocked}
                {busy}
                waitingSeconds={myBoard.pending
                    ? secondsLeft(myBoard.pending.scoreDeadlineAt, now)
                    : null}
                {onPegsChange}
                {onSubmit}
            />
        {:else if !game.codeCracker.secretLocked}
            <p class="hint">Waiting for Master to lock the secret…</p>
        {:else if myBoard.status === 'eliminated'}
            <p class="hint">Eliminated.</p>
        {:else if myBoard.status === 'solved'}
            <p class="hint">You cracked the secret.</p>
        {:else if phase === 'completed' && game.codeCracker.winnerSlotIndex !== null}
            <p class="hint" data-testid="result-hint">
                {winnerName} cracked the secret.
            </p>
        {/if}
        <GuessStack
            board={myBoard}
            scoringMode={game.codeCracker.options.scoringMode}
            positions={game.codeCracker.options.positions}
            maxGuesses={game.codeCracker.options.maxGuesses}
            {celebrateCrack}
        />
    {:else}
        <p class="hint">Spectating…</p>
    {/if}
</div>

<style>
    .guesser-main {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        overflow: auto;
    }
    .hint {
        padding: 0.75rem;
        color: #94a3b8;
    }
</style>
