<script lang="ts">
    import { PLAYER_COLORS } from '$lib/game/constants';

    type Player = 'X' | 'O';

    interface Props {
        player: Player;
        moveId: number;
        variant?: 'spooky' | 'classical';
        size?: 'board' | 'mini';
        animateEntrance?: boolean;
        /** Loop-collapse transition: shrink away vs grow into locked mark. */
        collapseMotion?: 'recede' | 'resolve' | null;
        reduceMotion?: boolean;
    }

    let {
        player,
        moveId,
        variant = 'spooky',
        size = 'board',
        animateEntrance = false,
        collapseMotion = null,
        reduceMotion = false
    }: Props = $props();

    const hue = $derived(player === 'X' ? PLAYER_COLORS[0] : PLAYER_COLORS[1]);
</script>

<div
    class="mark-root"
    class:mini={size === 'mini'}
    class:spooky={variant === 'spooky'}
    class:classical={variant === 'classical'}
    class:pop-in={animateEntrance}
    class:collapse-recede={variant === 'spooky' && collapseMotion === 'recede'}
    class:collapse-resolve={variant === 'spooky' && collapseMotion === 'resolve'}
    class:collapse-no-trans={reduceMotion}
    aria-hidden="true"
>
    <svg class="mark-svg" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        {#if player === 'X'}
            <path
                d="M 28 28 L 72 72 M 72 28 L 28 72"
                fill="none"
                stroke="#0f172a"
                stroke-width="18"
                stroke-linecap="round"
            />
            <path
                d="M 28 28 L 72 72 M 72 28 L 28 72"
                fill="none"
                stroke={hue}
                stroke-width="11"
                stroke-linecap="round"
            />
        {:else}
            <circle cx="50" cy="50" r="32" fill="none" stroke="#0f172a" stroke-width="16" />
            <circle cx="50" cy="50" r="32" fill="none" stroke={hue} stroke-width="10" />
        {/if}
    </svg>
    <span class="badge" style:background={hue}>{moveId}</span>
</div>

<style>
    .mark-root {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        flex: 0 0 auto;
        min-height: 0;
        max-height: 100%;
        overflow: hidden;
    }
    .mark-root.mini {
        overflow: hidden;
    }
    .mark-root.classical {
        flex: 1 1 auto;
    }
    .mark-svg {
        width: 100%;
        max-width: min(7rem, 78%);
        height: auto;
        max-height: 100%;
        aspect-ratio: 1;
        display: block;
    }
    .mark-root.spooky .mark-svg {
        max-width: min(5rem, 60%);
    }
    .mark-root.spooky {
        opacity: 0.5;
    }
    .mark-root.mini.spooky {
        opacity: 0.6;
    }
    @media (prefers-reduced-transparency: reduce) {
        .mark-root.spooky {
            opacity: 0.8;
        }
        .mark-root.mini.spooky {
            opacity: 0.8;
        }
    }
    .mark-root.classical .mark-svg {
        max-width: min(9rem, 92%);
    }
    .mark-root.mini .mark-svg {
        width: 82%;
        max-width: none;
    }
    .mark-root.mini.classical .mark-svg {
        width: 90%;
    }
    .mark-root.mini.spooky .mark-svg {
        width: 52%;
        max-width: min(1.75rem, 68%);
        max-height: 85%;
    }
    .badge {
        position: absolute;
        top: 0;
        right: 0;
        min-width: clamp(1.1rem, 0.8vw + 0.85rem, 1.5rem);
        height: clamp(1.1rem, 0.8vw + 0.85rem, 1.5rem);
        padding: 0 0.25rem;
        border-radius: 999px;
        font-size: clamp(0.55rem, 0.6vw + 0.45rem, 0.85rem);
        font-weight: 800;
        text-align: center;
        color: #fff;
        box-shadow: 0 0 0 2px #0f172a;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .mark-root.mini .badge {
        min-width: 0.52rem;
        height: 0.52rem;
        font-size: 0.38rem;
        padding: 0 0.05rem;
        border: 1px solid #0f172a;
        box-shadow: none;
        top: 1px;
        right: 1px;
    }
    .mark-root.mini.spooky .badge {
        min-width: 0.42rem;
        height: 0.42rem;
        font-size: 0.3rem;
        padding: 0 0.03rem;
        top: 1px;
        right: 1px;
    }
    .mark-root.spooky.collapse-recede:not(.collapse-no-trans) {
        animation: collapse-recede-kf var(--collapse-mark-dur, 0.92s) cubic-bezier(0.4, 0, 0.9, 0.35)
            forwards;
    }
    .mark-root.mini.spooky.collapse-recede:not(.collapse-no-trans) {
        animation-name: collapse-recede-kf-mini;
    }
    .mark-root.spooky.collapse-recede.collapse-no-trans {
        transform: scale(0.04);
        opacity: 0;
    }
    @keyframes collapse-recede-kf {
        from {
            transform: scale(1);
            opacity: 0.5;
        }
        to {
            transform: scale(0.04);
            opacity: 0;
        }
    }
    @keyframes collapse-recede-kf-mini {
        from {
            transform: scale(1);
            opacity: 0.6;
        }
        to {
            transform: scale(0.04);
            opacity: 0;
        }
    }
    .mark-root.spooky.collapse-resolve:not(.collapse-no-trans) {
        animation: collapse-resolve-kf var(--collapse-mark-dur, 1s) cubic-bezier(0.22, 1, 0.36, 1)
            forwards;
    }
    .mark-root.mini.spooky.collapse-resolve:not(.collapse-no-trans) {
        animation-name: collapse-resolve-kf-mini;
    }
    .mark-root.spooky.collapse-resolve:not(.collapse-no-trans) .mark-svg {
        animation: collapse-resolve-svg-kf var(--collapse-mark-dur, 1s) cubic-bezier(0.22, 1, 0.36, 1)
            forwards;
    }
    .mark-root.mini.spooky.collapse-resolve:not(.collapse-no-trans) .mark-svg {
        animation-name: collapse-resolve-svg-kf-mini;
    }
    .mark-root.spooky.collapse-resolve.collapse-no-trans {
        transform: scale(1);
        opacity: 1;
    }
    .mark-root.spooky.collapse-resolve.collapse-no-trans .mark-svg {
        max-width: min(9rem, 92%);
    }
    .mark-root.mini.spooky.collapse-resolve.collapse-no-trans .mark-svg {
        width: 82%;
        max-width: none;
    }
    @keyframes collapse-resolve-kf {
        from {
            transform: scale(1);
            opacity: 0.5;
        }
        to {
            transform: scale(1);
            opacity: 1;
        }
    }
    @keyframes collapse-resolve-kf-mini {
        from {
            transform: scale(1);
            opacity: 0.6;
        }
        to {
            transform: scale(1);
            opacity: 1;
        }
    }
    @keyframes collapse-resolve-svg-kf {
        from {
            max-width: min(5rem, 60%);
        }
        to {
            max-width: min(9rem, 92%);
        }
    }
    @keyframes collapse-resolve-svg-kf-mini {
        from {
            width: 52%;
            max-width: min(1.75rem, 68%);
        }
        to {
            width: 90%;
            max-width: none;
        }
    }
    .mark-root.classical.pop-in {
        animation: mark-pop 0.35s ease;
    }
    @keyframes mark-pop {
        from {
            transform: scale(0.6);
            opacity: 0;
        }
        to {
            transform: scale(1);
            opacity: 1;
        }
    }
</style>
