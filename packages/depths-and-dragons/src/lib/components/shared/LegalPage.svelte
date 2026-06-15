<script lang="ts">
    interface Props {
        title: string;
        html: string;
    }
    let { title, html }: Props = $props();
</script>

<svelte:head>
    <title>{title}</title>
</svelte:head>

<main class="legal-page">
    <article class="legal-content">
        {@html html}
    </article>
    <p class="back-link"><a href="/">← Back to home</a></p>
</main>

<style>
    .legal-page {
        max-width: 48rem;
        margin: 0 auto;
        padding: 2rem 1.5rem 4rem;
    }

    .legal-content :global(h1) {
        font-size: 1.75rem;
        font-weight: 700;
        margin: 0 0 0.25rem;
        color: var(--text-primary, #f1f5f9);
    }

    .legal-content :global(h2) {
        font-size: 1.2rem;
        font-weight: 600;
        margin: 2rem 0 0.5rem;
        color: var(--text-primary, #f1f5f9);
        border-bottom: 1px solid var(--border-light, #334155);
        padding-bottom: 0.25rem;
    }

    .legal-content :global(h3) {
        font-size: 1rem;
        font-weight: 600;
        margin: 1.25rem 0 0.35rem;
        color: var(--text-secondary, #cbd5e1);
    }

    .legal-content :global(p) {
        color: var(--text-secondary, #94a3b8);
        line-height: 1.65;
        margin: 0.6rem 0;
    }

    .legal-content :global(ul),
    .legal-content :global(ol) {
        color: var(--text-secondary, #94a3b8);
        padding-left: 1.5rem;
        margin: 0.5rem 0;
    }

    .legal-content :global(li) {
        margin: 0.2rem 0;
        line-height: 1.6;
    }

    .legal-content :global(strong) {
        color: var(--text-primary, #e2e8f0);
        font-weight: 600;
    }

    .legal-content :global(a) {
        color: var(--game-accent-primary, #fbbf24);
    }

    .legal-content :global(a:hover) {
        text-decoration: underline;
    }

    .legal-content :global(hr) {
        border: none;
        border-top: 1px solid var(--border-light, #334155);
        margin: 2rem 0;
    }

    .legal-content :global(code) {
        font-family: monospace;
        font-size: 0.875em;
        background: rgba(255, 255, 255, 0.08);
        padding: 0.1em 0.35em;
        border-radius: 0.25rem;
    }

    .back-link {
        margin-top: 2.5rem;
        font-size: 0.9rem;
    }

    .back-link a {
        color: var(--game-accent-primary, #fbbf24);
    }

    .back-link a:hover {
        text-decoration: underline;
    }
</style>
