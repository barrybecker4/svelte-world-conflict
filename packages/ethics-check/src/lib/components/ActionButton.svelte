<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLButtonAttributes } from 'svelte/elements';

    interface Props extends HTMLButtonAttributes {
        quiet?: boolean;
        children: Snippet;
    }

    let { quiet = false, children, ...rest }: Props = $props();
</script>

<button type="button" class={{ quiet }} {...rest}>{@render children()}</button>

<style>
    button {
        min-width: 5rem;
        max-width: 100%;
        min-height: 46px;
        padding: 0.5rem 1.1rem;
        background: var(--game-accent-soft, #fbbf24);
        border: 1px solid transparent;
        border-radius: 10px;
        color: #1c1403;
        font: inherit;
        font-size: 1.05rem;
        font-weight: 700;
        cursor: pointer;
        touch-action: manipulation;
    }
    button:hover:not(:disabled) {
        background: #fcd34d;
    }
    .quiet {
        background: transparent;
        border-color: #71717a;
        color: #f4f4f5;
    }
    .quiet:hover:not(:disabled) {
        background: rgb(255 255 255 / 0.08);
    }
    button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
</style>
