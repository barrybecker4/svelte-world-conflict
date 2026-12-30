<script lang="ts">
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
    import {
        formatPlayWindowCountdown,
        formatPlayWindowLocal,
        formatPlayWindowRemaining,
        getPlayWindowState
    } from 'multiplayer-framework/shared';

    interface Props {
        schedule: PlayWindowSchedule;
        variant?: 'home' | 'lobby' | 'waiting';
    }

    let { schedule, variant = 'home' }: Props = $props();

    // Stays null during SSR: the server's timezone (UTC) is not the player's.
    let nowMs = $state<number | null>(null);

    $effect(() => {
        nowMs = Date.now();
        const id = setInterval(() => {
            nowMs = Date.now();
        }, 1000);
        return () => clearInterval(id);
    });

    const windowState = $derived(nowMs === null ? null : getPlayWindowState(schedule, new Date(nowMs)));
    const message = $derived.by(() => {
        if (!windowState) {
            return 'Optional: more people often join at set times each day';
        }
        if (windowState.phase === 'active') {
            const remainingLabel = formatPlayWindowRemaining(windowState.countdownMs);
            return `Suggested group window is open (${remainingLabel} left) — you can still play anytime`;
        }
        const nextLabel = formatPlayWindowLocal(windowState.anchorAt);
        const countdownLabel = formatPlayWindowCountdown(windowState.countdownMs);
        return `Optional: more people often join around ${nextLabel} (in ${countdownLabel})`;
    });
</script>

<div
    class="play-window-banner"
    class:play-window-banner--active={windowState?.phase === 'active'}
    class:play-window-banner--home={variant === 'home'}
    class:play-window-banner--lobby={variant === 'lobby'}
    class:play-window-banner--waiting={variant === 'waiting'}
    data-testid="play-window-banner"
    role="status"
>
    {message}
</div>

<style>
    .play-window-banner {
        border: 1px solid rgba(148, 163, 184, 0.18);
        background: transparent;
        color: var(--text-tertiary, #94a3b8);
        border-radius: 8px;
        padding: 0.4rem 0.65rem;
        font-size: 0.75rem;
        line-height: 1.35;
        text-align: center;
        font-weight: 400;
    }

    .play-window-banner--active {
        border-color: rgba(34, 211, 238, 0.28);
        background: rgba(8, 47, 73, 0.18);
        color: var(--text-secondary, #cbd5e1);
    }

    .play-window-banner--home {
        margin: 0 0 0.85rem;
    }

    .play-window-banner--lobby {
        margin: 0 1.5rem 0.75rem;
    }

    .play-window-banner--waiting {
        margin: 0 0 0.75rem;
    }
</style>
