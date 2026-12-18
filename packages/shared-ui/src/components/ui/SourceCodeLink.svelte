<script lang="ts">
    import { SOURCE_REPO_URL } from '../../constants/urls';

    interface Props {
        class?: string;
    }

    let { class: className = '' }: Props = $props();
</script>

<p class={['source-code-link', className].filter(Boolean).join(' ')}>
    <a href={SOURCE_REPO_URL} data-testid="source-code-link" rel="noopener noreferrer">Source code</a>
    · AGPL-3.0
</p>

<style>
    .source-code-link {
        margin: 0.85rem 0 0;
        text-align: center;
        font-size: 0.75rem;
        line-height: 1.4;
        color: var(--text-secondary, #94a3b8);
    }

    .source-code-link a {
        color: var(--game-accent-soft, #60a5fa);
        text-decoration: underline;
    }

    .source-code-link a:hover {
        color: var(--text-primary, #f1f5f9);
    }

    .source-code-link a:focus-visible {
        outline: 2px solid var(--game-accent-soft, #60a5fa);
        outline-offset: 2px;
    }
</style>
