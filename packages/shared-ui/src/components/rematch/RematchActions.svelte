<script lang="ts">
    import Button from '../ui/Button.svelte';

    interface Props {
        hasRematch: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        /** Extra class on the actions row (games overlays may need layout tweaks). */
        class?: string;
    }

    let {
        hasRematch,
        rematchBusy = false,
        rematchError = null,
        onRematch,
        onJoinRematch,
        class: className = ''
    }: Props = $props();
</script>

{#if rematchError}
    <p class="rematch-error" role="alert">{rematchError}</p>
{/if}

{#if (hasRematch && onJoinRematch) || onRematch}
    <div class="rematch-actions {className}">
        {#if hasRematch && onJoinRematch}
            <Button
                variant="primary"
                size="md"
                onclick={onJoinRematch}
                disabled={rematchBusy}
                data-testid="game-summary-join-rematch"
            >
                {rematchBusy ? 'Joining…' : 'Join rematch'}
            </Button>
        {:else if onRematch}
            <Button
                variant="primary"
                size="md"
                onclick={onRematch}
                disabled={rematchBusy}
                data-testid="game-summary-rematch"
            >
                {rematchBusy ? 'Starting…' : 'Rematch'}
            </Button>
        {/if}
    </div>
{/if}

<style>
    .rematch-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
    }

    .rematch-error {
        margin: 0 0 0.5rem;
        color: var(--color-danger, #f87171);
        font-size: 0.875rem;
        text-align: center;
    }
</style>
