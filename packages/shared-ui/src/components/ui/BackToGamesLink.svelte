<script lang="ts">
    import { GAMES_LANDING_URL } from '../../constants/urls';

    interface Props {
        /** Visual placement variant. */
        variant?: 'overlay' | 'inline';
        class?: string;
    }

    let { variant = 'inline', class: className = '' }: Props = $props();
</script>

<a
    class={['back-to-games-link', `back-to-games-link--${variant}`, className].filter(Boolean).join(' ')}
    href={GAMES_LANDING_URL}
    data-testid="back-to-games-link"
>
    ← All multiplayer games
</a>

<style>
    .back-to-games-link {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        font-size: 0.875rem;
        font-weight: 500;
        color: var(--text-secondary, #94a3b8);
        text-decoration: none;
        transition: color 0.15s ease;
    }

    .back-to-games-link:hover {
        color: var(--text-primary, #f1f5f9);
        text-decoration: underline;
    }

    .back-to-games-link--overlay {
        position: absolute;
        top: var(--space-4, 1rem);
        left: var(--space-4, 1rem);
        z-index: 1;
        padding: 0.35rem 0.65rem;
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.35);
        border: 1px solid var(--border-light, rgba(148, 163, 184, 0.35));
        backdrop-filter: blur(6px);
    }

    .back-to-games-link--overlay:hover {
        background: rgba(96, 165, 250, 0.15);
        border-color: var(--game-accent-soft, rgba(96, 165, 250, 0.5));
        text-decoration: none;
    }
</style>
