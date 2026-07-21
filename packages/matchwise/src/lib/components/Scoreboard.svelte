<script lang="ts">
    import type { Action } from 'svelte/action';
    import type { MatchwiseCard as CardType, MatchwiseFoundMatch } from '$lib/game/types';
    import PlayerMatchHistoryDialog from './PlayerMatchHistoryDialog.svelte';
    import PlayerMatchHistoryPopover from './PlayerMatchHistoryPopover.svelte';

    interface Props {
        players: import('$lib/game/types').Player[];
        scores: Record<string, number>;
        lastScorerSlot: number | null;
        foundMatchesBySlot?: Record<string, MatchwiseFoundMatch[]>;
        cardsById?: Record<string, CardType>;
        highlightedSlot?: number | null;
        practice?: boolean;
        registerFlyTarget?: (slotIndex: number, el: HTMLElement | null) => void;
    }

    let {
        players,
        scores,
        lastScorerSlot,
        foundMatchesBySlot = {},
        cardsById = {},
        highlightedSlot = null,
        practice = false,
        registerFlyTarget = undefined
    }: Props = $props();

    const seated = $derived(players.filter(p => p.name.trim()));
    const HOVER_CLOSE_MS = 120;

    let dialogHistorySlot = $state<number | null>(null);
    let hoverHistorySlot = $state<number | null>(null);
    let hoverCloseTimer = $state<ReturnType<typeof setTimeout> | null>(null);
    let rowEls = $state<Record<number, HTMLElement | undefined>>({});

    const scoreboardRowRef: Action<HTMLElement, number> = (node, slotIndex) => {
        rowEls[slotIndex] = node;
        registerFlyTarget?.(slotIndex, node);
        return {
            destroy() {
                delete rowEls[slotIndex];
                registerFlyTarget?.(slotIndex, null);
            }
        };
    };

    function supportsHover(): boolean {
        return typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
    }

    function clearHoverCloseTimer() {
        if (hoverCloseTimer !== null) {
            clearTimeout(hoverCloseTimer);
            hoverCloseTimer = null;
        }
    }

    function showHoverPreview(slotIndex: number) {
        if (!supportsHover() || dialogHistorySlot !== null) return;
        clearHoverCloseTimer();
        hoverHistorySlot = slotIndex;
    }

    function scheduleHideHoverPreview() {
        if (!supportsHover()) return;
        clearHoverCloseTimer();
        hoverCloseTimer = setTimeout(() => {
            hoverHistorySlot = null;
            hoverCloseTimer = null;
        }, HOVER_CLOSE_MS);
    }

    function keepHoverPreview() {
        clearHoverCloseTimer();
    }

    function openDialog(slotIndex: number) {
        clearHoverCloseTimer();
        hoverHistorySlot = null;
        dialogHistorySlot = slotIndex;
    }

    function closeDialog() {
        dialogHistorySlot = null;
    }

    const dialogPlayer = $derived(
        dialogHistorySlot !== null ? seated.find(p => p.slotIndex === dialogHistorySlot) : undefined
    );

    const hoverPlayer = $derived(
        hoverHistorySlot !== null ? seated.find(p => p.slotIndex === hoverHistorySlot) : undefined
    );
</script>

<div class="scoreboard" data-testid="scoreboard">
    {#if practice}
        <span class="practice-badge">Practice</span>
    {/if}
    <ul class="score-list">
        {#each seated as player (player.slotIndex)}
            <li
                class:last-scorer={lastScorerSlot === player.slotIndex}
                class:claim-highlight={highlightedSlot === player.slotIndex}
                data-testid="scoreboard-player-{player.slotIndex}"
                use:scoreboardRowRef={player.slotIndex}
            >
                <span class="dot" style:background={player.color}></span>
                <button
                    type="button"
                    class="name-btn"
                    title={player.name}
                    onclick={() => openDialog(player.slotIndex)}
                    onpointerenter={() => showHoverPreview(player.slotIndex)}
                    onpointerleave={scheduleHideHoverPreview}
                    aria-haspopup="dialog"
                    aria-expanded={dialogHistorySlot === player.slotIndex}
                    data-testid="scoreboard-player-name-{player.slotIndex}"
                >
                    {player.name}
                </button>
                <span class="score">{scores[String(player.slotIndex)] ?? 0}</span>
            </li>
        {/each}
    </ul>
</div>

{#if hoverPlayer && dialogHistorySlot === null}
    <PlayerMatchHistoryPopover
        playerName={hoverPlayer.name}
        matches={foundMatchesBySlot[String(hoverPlayer.slotIndex)] ?? []}
        {cardsById}
        anchorEl={rowEls[hoverPlayer.slotIndex] ?? null}
        open={hoverHistorySlot === hoverPlayer.slotIndex}
        onenter={keepHoverPreview}
        onleave={scheduleHideHoverPreview}
    />
{/if}

{#if dialogPlayer}
    <PlayerMatchHistoryDialog
        playerName={dialogPlayer.name}
        matches={foundMatchesBySlot[String(dialogPlayer.slotIndex)] ?? []}
        {cardsById}
        open={dialogHistorySlot === dialogPlayer.slotIndex}
        onclose={closeDialog}
    />
{/if}

<style>
    .scoreboard {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .practice-badge {
        align-self: flex-start;
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 0.2rem 0.5rem;
        border-radius: 0.35rem;
        background: color-mix(in srgb, var(--game-accent-primary, #a78bfa) 20%, transparent);
        color: var(--game-accent-primary, #a78bfa);
    }

    .score-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.35rem 0.5rem;
        border-radius: 0.5rem;
        transition: background 0.2s;
    }

    li.last-scorer {
        background: color-mix(in srgb, var(--game-accent-primary, #fbbf24) 12%, transparent);
    }

    li.claim-highlight {
        background: color-mix(in srgb, var(--game-accent-primary, #fbbf24) 22%, transparent);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--game-accent-primary, #fbbf24) 45%, transparent);
    }

    .dot {
        width: 0.65rem;
        height: 0.65rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .name-btn {
        flex: 1;
        min-width: 0;
        font-size: 0.9rem;
        text-align: left;
        background: none;
        border: none;
        color: inherit;
        padding: 0;
        cursor: pointer;
        border-radius: 0.25rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .name-btn:hover,
    .name-btn:focus-visible {
        color: var(--game-accent-soft, #3dd15f);
        outline: 2px solid color-mix(in srgb, var(--game-accent-primary, #27a645) 50%, transparent);
        outline-offset: 2px;
    }

    .score {
        font-variant-numeric: tabular-nums;
        font-weight: 600;
        flex-shrink: 0;
    }
</style>
