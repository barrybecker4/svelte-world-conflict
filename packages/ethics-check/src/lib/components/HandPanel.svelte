<script lang="ts">
    import { getDilemmaById } from '#lib/core/dilemmaBank.js';

    interface Props {
        hand: string[];
        /** Null once the Reply no longer matters, after the game ends. */
        replyText: string | null;
        /** True while the Reply applies to the question being answered now, not to the next turn. */
        replyInPlay: boolean;
        discardingId: string | null;
        drawingId: string | null;
        busy: boolean;
        /** Set when the player must pick a card to give away. */
        onGive?: (dilemmaId: string) => void;
    }

    let { hand, replyText, replyInPlay, discardingId, drawingId, busy, onGive }: Props = $props();

    function promptFor(id: string): string {
        return getDilemmaById(id)?.prompt ?? id;
    }

    function give(event: MouseEvent, id: string) {
        // The picker can appear under a double tap on the previous step's button.
        if (event.detail > 1) return;
        onGive?.(id);
    }
</script>

<section class={{ giving: onGive }} data-testid="your-hand">
    <div class="heading">
        {#if !onGive}
            <h3>Your cards</h3>
        {/if}
        {#if replyText}
            <p>
                {replyInPlay ? 'You are hoping for' : 'On your next turn you want'}
                <strong data-testid="my-reply">{replyText}</strong>
            </p>
        {/if}
    </div>
    {#if hand.length === 0}
        <p data-testid="empty-hand">You have no cards left.</p>
    {:else}
        <ul>
            {#each hand as id (id)}
                <li class={{ discarding: discardingId === id, drawing: drawingId === id }}>
                    {#if onGive}
                        <button
                            type="button"
                            disabled={busy}
                            data-testid="hand-card"
                            onclick={event => give(event, id)}
                        >
                            {promptFor(id)}
                        </button>
                    {:else}
                        <p class="card" data-testid="hand-card">{promptFor(id)}</p>
                    {/if}
                </li>
            {/each}
        </ul>
    {/if}
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        margin-top: 0.75rem;
    }
    section.giving {
        margin-top: 0;
    }
    .heading {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.25rem 1rem;
    }
    h3,
    p {
        margin: 0;
    }
    h3 {
        font-size: 1.15rem;
        font-weight: 700;
        color: #fafafa;
    }
    p {
        color: #cbd5e1;
    }
    strong {
        color: var(--game-accent-soft, #fbbf24);
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
    }
    li {
        background: #18181b;
        border: 1px solid #3f3f46;
        border-radius: 14px;
    }
    .giving li {
        border-width: 2px;
    }
    .giving li:hover {
        border-color: var(--game-accent-soft, #fbbf24);
    }
    .card {
        padding: 0.85rem 1.2rem;
        line-height: 1.5;
        color: #d4d4d8;
    }
    button {
        display: block;
        width: 100%;
        min-height: 44px;
        padding: 1.1rem 1.2rem;
        background: none;
        border: 0;
        border-radius: 12px;
        color: #fafafa;
        font: inherit;
        font-size: 1.1rem;
        line-height: 1.5;
        text-align: left;
        cursor: pointer;
        touch-action: manipulation;
    }
    button:disabled {
        cursor: not-allowed;
    }
    .discarding {
        animation: discard-card 0.72s ease-in forwards;
    }
    .drawing {
        animation: draw-card 0.64s ease-out;
        border-color: var(--game-accent-soft, #fbbf24);
    }
    @keyframes discard-card {
        to {
            transform: translateY(18px) scale(0.92);
            opacity: 0;
        }
    }
    @keyframes draw-card {
        from {
            transform: translateY(-16px) scale(0.94);
            opacity: 0;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .discarding,
        .drawing {
            animation: none;
        }
    }
</style>
