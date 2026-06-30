<script lang="ts">
    import type { PuzzleWord } from '$lib/game/types';
    import { Modal } from 'shared-ui';

    interface Props {
        isOpen?: boolean;
        allWords?: PuzzleWord[];
        foundWords?: Set<string>;
        onclose?: () => void;
    }

    let { isOpen = false, allWords = [], foundWords = new Set(), onclose }: Props = $props();

    const groupedByLength = $derived.by(() => {
        const groups = new Map<number, PuzzleWord[]>();
        for (const entry of allWords) {
            const list = groups.get(entry.length) ?? [];
            list.push(entry);
            groups.set(entry.length, list);
        }
        return [...groups.entries()].sort((a, b) => b[0] - a[0]);
    });

    const totalPoints = $derived(allWords.reduce((sum, entry) => sum + entry.points, 0));

    const title = $derived(
        allWords.length === 1
            ? `All words in this puzzle (1 word, ${totalPoints} pts)`
            : `All words in this puzzle (${allWords.length} words, ${totalPoints} pts)`
    );
</script>

<Modal {isOpen} {title} width="min(520px, 92vw)" height="80vh" customClass="all-words-modal" onclose={onclose}>
    <div class="modal-body" data-testid="all-words-modal">
        <p class="legend">Highlighted = found by someone</p>
        <div class="word-list" data-testid="all-words-list">
            {#each groupedByLength as [length, words] (length)}
                <section class="length-group">
                    <h3>{length}-letter words</h3>
                    <ul>
                        {#each words as entry (entry.word)}
                            <li class:found={foundWords.has(entry.word)}>
                                <span class="word">{entry.word}</span>
                                <span class="pts">+{entry.points}</span>
                            </li>
                        {/each}
                    </ul>
                </section>
            {/each}
        </div>
    </div>
</Modal>

<style>
    :global(.all-words-modal) {
        display: flex;
        flex-direction: column;
    }

    .modal-body {
        padding: 0 1rem 1rem;
        display: flex;
        flex-direction: column;
        min-height: 0;
        max-height: calc(80vh - 4rem);
    }

    .legend {
        margin: 0 0 0.75rem;
        font-size: 0.9375rem;
        color: #a1a1aa;
    }

    .word-list {
        overflow-y: auto;
        flex: 1;
        min-height: 0;
    }

    .length-group {
        margin-bottom: 1rem;
    }

    .length-group h3 {
        margin: 0 0 0.4rem;
        font-size: 0.9375rem;
        font-weight: 600;
        color: #d4d4d8;
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }

    ul {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.85rem;
    }

    li {
        font-family: ui-monospace, monospace;
        font-size: 0.9375rem;
        color: #71717a;
    }

    li.found {
        color: var(--game-accent-primary, #a78bfa);
    }

    .word {
        margin-right: 0.25rem;
    }

    .pts {
        font-size: 0.8125rem;
        color: #71717a;
    }

    li.found .pts {
        color: #a1a1aa;
    }
</style>
