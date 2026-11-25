<script lang="ts">
    import { untrack } from 'svelte';
    import type { GameRecord } from '#lib/game/types.js';
    import { winnerSeatIndex } from '#lib/client/winnerPresentation.js';
    import { secondsLeft } from '#lib/client/countdown.js';
    import { canFitEqualColumns, COLUMN_GAP_REM, remToPx } from '../guess-board/columnLayout.js';
    import GuessStack from '../guess-board/GuessStack.svelte';
    import { autoScoreCountdownText, detectAutoScored, type PendingDeadlines } from './autoScoreNotice.js';

    const AUTO_SCORED_NOTICE_MS = 3000;

    interface Props {
        game: GameRecord;
        focusedSlot: number;
        onFocus: (slot: number) => void;
        onAutoScore: (guesserSlot: number) => void | Promise<void>;
        now?: number;
        celebrateCrack?: boolean;
    }

    let { game, focusedSlot, onFocus, onAutoScore, now = Date.now(), celebrateCrack = false }: Props = $props();

    const boards = $derived(game.codeCracker.boards);
    const positions = $derived(game.codeCracker.options.positions);
    const winnerSlot = $derived(
        winnerSeatIndex({
            status: game.status,
            winnerSlotIndex: game.codeCracker.winnerSlotIndex,
            noWinner: game.codeCracker.noWinner
        })
    );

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

    let seenDeadlines: PendingDeadlines = new Map();
    let autoScoredUntil = $state<Record<number, number>>({});

    $effect(() => {
        const at = Date.now();
        const { autoScored, next } = detectAutoScored(seenDeadlines, boards, at);
        seenDeadlines = next;
        if (autoScored.length === 0) return;
        const until = { ...untrack(() => autoScoredUntil) };
        for (const slot of autoScored) until[slot] = at + AUTO_SCORED_NOTICE_MS;
        autoScoredUntil = until;
    });

    function countdown(deadline: number): string {
        return autoScoreCountdownText(secondsLeft(deadline, now));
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
        {@const isWinner = winnerSlot === board.slotIndex}
        <section
            class="col"
            class:focused
            class:winner={isWinner}
            class:pending={board.status === 'waiting_score'}
            data-testid={`master-col-${board.slotIndex}`}
            data-winner={isWinner ? 'true' : undefined}
        >
            <button type="button" class="head" onclick={() => onFocus(board.slotIndex)}>
                {player?.name ?? `Seat ${board.slotIndex}`}
                {#if isWinner}
                    <span class="winner-chip">Winner</span>
                {/if}
                {#if board.status === 'waiting_score' && board.pending}
                    <span
                        class="timer"
                        title="This guess is scored automatically when the timer runs out. Click Score to score it now."
                        data-testid={`auto-score-timer-${board.slotIndex}`}
                        >{countdown(board.pending.scoreDeadlineAt)}</span
                    >
                {:else if (autoScoredUntil[board.slotIndex] ?? 0) > now}
                    <span class="auto-scored" role="status" data-testid={`auto-scored-${board.slotIndex}`}
                        >Auto-scored</span
                    >
                {/if}
            </button>
            <GuessStack
                {board}
                scoringMode={game.codeCracker.options.scoringMode}
                positions={game.codeCracker.options.positions}
                maxGuesses={game.codeCracker.options.maxGuesses}
                showAutoScore={board.status === 'waiting_score'}
                autoScoreTitle={board.pending
                    ? `Score this guess now (${countdown(board.pending.scoreDeadlineAt)})`
                    : ''}
                onAutoScore={() => onAutoScore(board.slotIndex)}
                compact={squish && !focused}
                celebrateCrack={celebrateCrack && isWinner}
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
    .col.winner {
        border-color: rgb(34 197 94 / 0.65);
        background: rgb(34 197 94 / 0.12);
    }
    .winner-chip {
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #4ade80;
    }
    .head {
        display: flex;
        flex-wrap: wrap;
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
    .auto-scored {
        font-size: 0.75rem;
        font-weight: 600;
        color: #4ade80;
    }
    .timer {
        font-size: 0.75rem;
        font-weight: 600;
        color: #fbbf24;
    }
</style>
