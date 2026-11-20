<script lang="ts">
    import type { Snippet } from 'svelte';
    import Button from '../ui/Button.svelte';
    import Spinner from '../ui/Spinner.svelte';

    interface Props {
        placeholder?: string;
        buttonText?: string;
        error?: string | null;
        loading?: boolean;
        /** Status text shown under the join row while loading. */
        loadingText?: string;
        showHeader?: boolean;
        headerActions?: Snippet;
        onjoin?: (detail: { gameId: string }) => void;
    }

    let {
        placeholder = 'Enter game ID (or paste /game/...)',
        buttonText = 'Join',
        error = null,
        loading = false,
        loadingText = 'Joining game… this can take a few seconds.',
        showHeader = true,
        headerActions,
        onjoin
    }: Props = $props();

    let joinGameId = $state('');

    function normalizeGameId(input: string): string {
        const trimmed = input.trim();
        if (!trimmed) return '';

        const afterGame = trimmed.split('/game/').pop() ?? trimmed;
        const lastSegment = afterGame.split('/').filter(Boolean).pop() ?? afterGame;
        return lastSegment.trim();
    }

    function handleJoin() {
        const id = normalizeGameId(joinGameId);
        onjoin?.({ gameId: id });
    }

    function handleJoinKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleJoin();
        }
    }
</script>

<section class="quick-join">
    {#if showHeader || headerActions}
        <div class="quick-join-header">
            {#if showHeader}
                <h2>Quick Join</h2>
            {/if}
            {#if headerActions}
                <div class="header-actions">
                    {@render headerActions()}
                </div>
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
            autocapitalize="none"
            autocorrect="off"
            spellcheck="false"
            disabled={loading}
        />
        <Button variant="primary" size="md" onclick={handleJoin} disabled={loading} {loading}>
            {buttonText}
        </Button>
    </div>

    {#if loading}
        <div class="join-status" role="status" aria-live="polite">
            <Spinner size="sm" text={loadingText} />
        </div>
    {/if}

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

    .header-actions {
        margin-left: auto;
    }

    .quick-join h2 {
        margin: 0;
        font-size: 0.9rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--text-tertiary);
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
        color: var(--color-gray-200);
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

    .join-status {
        margin: 0.75rem 0 0;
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
