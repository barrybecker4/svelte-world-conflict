<script lang="ts">
    import type { GameRecord } from '#lib/game/types.js';
    import { canFitEqualColumns, COLUMN_GAP_REM, remToPx } from './columnLayout.js';
    import GuessStack from './GuessStack.svelte';

    interface Props {
        game: GameRecord;
        focusedSlot: number;
        onFocus: (slot: number) => void;
        onAutoScore: (guesserSlot: number) => void | Promise<void>;
        now?: number;
    }

    let { game, focusedSlot, onFocus, onAutoScore, now = Date.now() }: Props = $props();

    const boards = $derived(game.codeCracker.boards);
    const positions = $derived(game.codeCracker.options.positions);

    let columnsEl = $state<HTMLDivElement | null>(null);
    let squish = $state(false);

    function contentWidthPx(el: HTMLElement): number {
        const style = getComputedStyle(el);
        return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }

    $effect(() => {
        const el = columnsEl;
        const count = boards.length;
        const pos = positions;
        if (!el) return;

        const apply = (widthPx: number) => {
            squish = !canFitEqualColumns(widthPx, count, pos, remToPx(COLUMN_GAP_REM));
        };
        apply(contentWidthPx(el));

        const ro = new ResizeObserver(entries => {
            const w = entries[0]?.contentRect.width ?? contentWidthPx(el);
            apply(w);
        });
        ro.observe(el);
        return () => ro.disconnect();
    });

    function countdown(deadline: number): string {
        const s = Math.max(0, Math.ceil((deadline - now) / 1000));
        return `${s}s`;
    }
</script>

<div
    class="columns"
    class:squish
    bind:this={columnsEl}
    data-testid="master-columns"
    data-squish={squish ? 'true' : 'false'}
>
    {#each boards as board (board.slotIndex)}
        {@const player = game.players.find(p => p.slotIndex === board.slotIndex)}
        {@const focused = focusedSlot === board.slotIndex}
        <section
            class="col"
            class:focused
            class:pending={board.status === 'waiting_score'}
            data-testid={`master-col-${board.slotIndex}`}
        >
            <button type="button" class="head" onclick={() => onFocus(board.slotIndex)}>
                {player?.name ?? `Seat ${board.slotIndex}`}
                {#if board.status === 'waiting_score' && board.pending}
                    <span class="timer">{countdown(board.pending.scoreDeadlineAt)}</span>
                {/if}
            </button>
            <GuessStack
                {board}
                scoringMode={game.codeCracker.options.scoringMode}
                positions={game.codeCracker.options.positions}
                showAutoScore={board.status === 'waiting_score'}
                autoScoreTitle={board.pending
                    ? `Score this guess now (auto-scores in ${countdown(board.pending.scoreDeadlineAt)})`
                    : 'Score this guess now'}
                onAutoScore={() => onAutoScore(board.slotIndex)}
                compact={squish && !focused}
            />
        </section>
    {/each}
</div>

<style>
    .columns {
        display: flex;
        gap: 0.5rem;
        flex: 1;
        min-height: 0;
        min-width: 0;
        overflow-x: auto;
        padding: 0.5rem;
    }
    .col {
        flex: 1 1 0;
        min-width: 0;
        max-width: 100%;
        display: flex;
        flex-direction: column;
        border: 1px solid rgb(148 163 184 / 0.25);
        border-radius: 0.5rem;
        background: rgb(15 23 42 / 0.45);
        transition:
            flex-basis 160ms ease,
            min-width 160ms ease;
    }
    .columns.squish .col:not(.focused) {
        flex: 0 1 5.5rem;
        min-width: 4.5rem;
    }
    .columns.squish .col.focused {
        flex: 1 1 40%;
        min-width: 16rem;
    }
    .col.pending .head {
        background: rgb(251 191 36 / 0.2);
    }
    .col.focused .head {
        outline: 2px solid var(--game-accent-500, #38bdf8);
    }
    .head {
        display: flex;
        justify-content: space-between;
        gap: 0.35rem;
        width: 100%;
        text-align: left;
        padding: 0.5rem 0.65rem;
        border: 0;
        border-bottom: 1px solid rgb(148 163 184 / 0.2);
        background: transparent;
        color: inherit;
        font-weight: 700;
        cursor: pointer;
    }
    .timer {
        font-size: 0.75rem;
        font-weight: 600;
        color: #fbbf24;
    }
</style>
