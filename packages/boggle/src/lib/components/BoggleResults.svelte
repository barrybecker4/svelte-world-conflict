<script lang="ts">
    import type { GameRecord, Player } from '#lib/game/types.js';
    import { pickWinners } from '#lib/game/scoring.js';
    import AllWordsModal from './AllWordsModal.svelte';
    import { Button, RematchActions, TruncatedName, pluralize } from 'shared-ui';

    interface Props {
        game: GameRecord;
        players: Player[];
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        game,
        players,
        rematchBusy = false,
        rematchError = null,
        onRematch,
        onJoinRematch
    }: Props = $props();

    let showAllWords = $state(false);
    const hasRematch = $derived(!!game.rematchGameId);

    const breakdown = $derived(game.boggle.breakdown);
    const scores = $derived(game.boggle.scores);
    const allPuzzleWords = $derived(game.boggle.allPuzzleWords);
    const namedPlayers = $derived(players.filter(p => p.name.trim()));
    const winners = $derived(
        breakdown
            ? pickWinners(
                  scores,
                  namedPlayers.map(p => p.slotIndex)
              )
            : []
    );
    const rankedPlayers = $derived(
        namedPlayers.slice().sort((a, b) => {
            const scoreA = scores[String(a.slotIndex)] ?? 0;
            const scoreB = scores[String(b.slotIndex)] ?? 0;
            return scoreB - scoreA || a.slotIndex - b.slotIndex;
        })
    );

    const foundWords = $derived.by(() => {
        const words = new Set<string>();
        if (!breakdown) return words;
        for (const slot of Object.values(breakdown.bySlot)) {
            for (const w of slot.words) {
                words.add(w.word.toUpperCase());
            }
        }
        return words;
    });

    function slotBreakdown(slot: number) {
        return breakdown?.bySlot[String(slot)] ?? null;
    }
</script>

{#if breakdown}
    <div class="results" data-testid="boggle-results">
        <div class="results-header">
            <h2>Final scores</h2>
            {#if allPuzzleWords && allPuzzleWords.length > 0}
                <Button
                    variant="secondary"
                    size="sm"
                    onclick={() => (showAllWords = true)}
                    data-testid="show-all-words-btn"
                >
                    Show all words
                </Button>
            {/if}
        </div>
        {#each rankedPlayers as player (player.slotIndex)}
            {@const slot = slotBreakdown(player.slotIndex)}
            {@const points = scores[String(player.slotIndex)] ?? 0}
            <section class="player-result" class:winner={winners.includes(player.slotIndex)}>
                <header>
                    <span class="dot" style:background={player.color}></span>
                    <TruncatedName name={player.name} />
                    <span class="points">{pluralize(points, 'pt')}</span>
                    {#if winners.includes(player.slotIndex)}
                        <span class="badge">Winner</span>
                    {/if}
                </header>
                {#if slot && slot.words.length > 0}
                    <ul>
                        {#each slot.words as w}
                            <li class:invalid={!w.valid || w.duplicate}>
                                {w.word}
                                <span class="pts">
                                    {#if w.duplicate}
                                        (duplicate)
                                    {:else if !w.valid}
                                        ({w.reason ?? 'invalid'})
                                    {:else}
                                        +{w.points}
                                    {/if}
                                </span>
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <p class="empty">No valid words</p>
                {/if}
            </section>
        {/each}

        <div class="rematch-row">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                {onJoinRematch}
            />
        </div>
    </div>

    {#if allPuzzleWords && allPuzzleWords.length > 0}
        <AllWordsModal
            isOpen={showAllWords}
            allWords={allPuzzleWords}
            {foundWords}
            onclose={() => (showAllWords = false)}
        />
    {/if}
{/if}

<style>
    .results {
        margin-top: 1.5rem;
    }

    .results-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 1rem;
        flex-wrap: wrap;
    }

    .results h2 {
        font-size: 1.375rem;
        margin: 0;
    }

    .player-result {
        border: 1px solid #3f3f46;
        border-radius: 0.75rem;
        padding: 0.9rem 1.15rem;
        margin-bottom: 0.75rem;
        background: #18181b;
    }

    .player-result.winner {
        border-color: var(--game-accent-primary, #a78bfa);
    }

    header {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        margin-bottom: 0.5rem;
        font-size: 1.125rem;
        min-width: 0;
    }

    .dot {
        width: 0.75rem;
        height: 0.75rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .points {
        margin-left: auto;
        font-weight: 600;
        font-size: 1.1875rem;
        flex-shrink: 0;
    }

    .badge {
        font-size: 0.9375rem;
        padding: 0.2rem 0.55rem;
        border-radius: 999px;
        background: var(--game-accent-primary, #a78bfa);
        color: #18181b;
        flex-shrink: 0;
    }

    ul {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.75rem;
    }

    li {
        font-family: ui-monospace, monospace;
        font-size: 1rem;
    }

    li.invalid {
        text-decoration: line-through;
        text-decoration-thickness: 1.5px;
        text-decoration-color: #a1a1aa;
        color: #e4e4e7;
    }

    li.invalid .pts {
        color: #a1a1aa;
    }

    .pts {
        color: #a1a1aa;
        font-size: 0.9375rem;
    }

    .empty {
        color: #71717a;
        font-size: 1rem;
        margin: 0;
    }

    .rematch-row {
        margin-top: 1rem;
        display: flex;
        justify-content: center;
    }
</style>
