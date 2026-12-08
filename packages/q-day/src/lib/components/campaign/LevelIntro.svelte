<script lang="ts">
    import { onDestroy } from 'svelte';
    import ToyBadge from '../lab/ToyBadge.svelte';

    interface Props {
        title: string;
        body: string;
        seconds?: number;
        oncontinue: () => void;
    }

    let { title, body, seconds = 20, oncontinue }: Props = $props();

    let remaining = $state(seconds);
    const timer = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
            clearInterval(timer);
            oncontinue();
        }
    }, 1000);

    onDestroy(() => clearInterval(timer));
</script>

<section class="intro" data-testid="level-intro">
    <header class="head">
        <ToyBadge />
        <h2>{title}</h2>
    </header>
    <p class="body">{body}</p>
    <div class="actions">
        <button type="button" data-testid="level-intro-continue" onclick={oncontinue}> Continue </button>
        <span class="timer" aria-live="polite">Auto in {Math.max(remaining, 0)}s</span>
    </div>
</section>

<style>
    .intro {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h2 {
        margin: 0;
        font-size: 1.25rem;
    }
    .body {
        margin: 0;
        color: #cbd5e1;
        line-height: 1.45;
    }
    .actions {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
    }
    button {
        min-height: 44px;
        padding: 0.45rem 0.9rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 700;
        cursor: pointer;
        touch-action: manipulation;
    }
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .timer {
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
