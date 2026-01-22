<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import type { Snippet } from 'svelte';
    import { Button } from 'shared-ui';

    interface Props {
        placeholder?: string;
        buttonText?: string;
        error?: string | null;
        loading?: boolean;
        showHeader?: boolean;
        headerActions?: Snippet;
    }

    let {
        placeholder = 'Enter game ID (or paste /game/...)',
        buttonText = 'Join',
        error = null,
        loading = false,
        showHeader = true,
        headerActions
    }: Props = $props();

    const dispatch = createEventDispatcher<{
        join: { gameId: string };
    }>();

    let joinGameId = $state('');

    /**
     * Normalize game ID from various input formats
     * Handles full URLs, /game/{id} paths, or just the ID
     */
    function normalizeGameId(input: string): string {
        const trimmed = input.trim();
        if (!trimmed) return '';

        // Allow pasting a full URL or a /game/{id} path.
        const afterGame = trimmed.split('/game/').pop() ?? trimmed;
        const lastSegment = afterGame.split('/').filter(Boolean).pop() ?? afterGame;
        return lastSegment.trim();
    }

    function handleJoin() {
        const id = normalizeGameId(joinGameId);
        if (!id) {
            dispatch('join', { gameId: '' });
            return;
        }
        dispatch('join', { gameId: id });
    }

    function handleJoinKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleJoin();
        }
    }
</script>

<section class="quick-join">
    {#if showHeader}
        <div class="quick-join-header">
            <h2>Quick Join</h2>
            {#if headerActions}
                {@render headerActions()}
            {/if}
        </div>
    {/if}

    <div class="join-row">
        <input
            class="join-input"
            bind:value={joinGameId}
            {placeholder}
            onkeydown={handleJoinKeydown}
            aria-label="Game ID"
            inputmode="text"
            autocomplete="off"
            disabled={loading}
        />
        <Button variant="success" size="md" onclick={handleJoin} disabled={loading}>
            {buttonText}
        </Button>
    </div>

    {#if error}
        <div class="join-error" role="alert">{error}</div>
    {/if}
</section>

<style>
    .quick-join {
        border-top: 1px solid rgba(148, 163, 184, 0.2);
        padding-top: 1.25rem;
    }

    .quick-join-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 0.75rem;
    }

    .quick-join h2 {
        margin: 0;
        font-size: 0.9rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #94a3b8;
    }

    .join-row {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 0.75rem;
        align-items: center;
    }

    .join-input {
        width: 100%;
        padding: 0.85rem 1rem;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(2, 6, 23, 0.35);
        color: #e2e8f0;
        font-size: 0.95rem;
    }

    .join-input:focus {
        outline: none;
        border-color: rgba(96, 165, 250, 0.7);
        box-shadow: 0 0 0 3px rgba(96, 165, 250, 0.2);
    }

    .join-input:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .join-error {
        margin-top: 0.75rem;
        color: #fca5a5;
        background: rgba(239, 68, 68, 0.12);
        border: 1px solid rgba(239, 68, 68, 0.3);
        padding: 0.6rem 0.75rem;
        border-radius: 10px;
    }

    @media (max-width: 820px) {
        .join-row {
            grid-template-columns: 1fr;
        }
    }
</style>
