<script lang="ts">
    import ToyBadge from '../lab/ToyBadge.svelte';

    interface Props {
        title: string;
        body: string;
        oncontinue: () => void;
    }

    let { title, body, oncontinue }: Props = $props();
</script>

<section class="intro" data-testid="level-intro">
    <header class="head">
        <ToyBadge />
        <h2>{title}</h2>
    </header>
    <p class="body">{body}</p>
    <div class="actions">
        <button type="button" data-testid="level-intro-continue" onclick={oncontinue}>Start exploration →</button>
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
        line-height: 1.5;
    }
    .actions {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
    }
    button {
        min-height: 44px;
        padding: 0.45rem 1rem;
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
</style>
