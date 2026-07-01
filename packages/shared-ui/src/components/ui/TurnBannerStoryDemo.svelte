<script lang="ts">
    import TurnBanner from './TurnBanner.svelte';
    import type { TurnBannerPlayer } from '../../types';

    interface Props {
        player?: TurnBannerPlayer | null;
        type?: 'turn' | 'elimination' | 'victory';
        bannerText?: string;
        winner?: TurnBannerPlayer | 'DRAWN_GAME' | null;
        duration?: number;
    }

    let {
        player = null,
        type = 'turn',
        bannerText = undefined,
        winner = null,
        duration = 0
    }: Props = $props();
</script>

<div class="demo-scene">
    <p class="demo-hint">Game board area — tap banner to dismiss</p>
    <TurnBanner {player} {type} {bannerText} {winner} {duration} />
</div>

<style>
    .demo-scene {
        position: relative;
        width: 100%;
        min-height: 100vh;
        background:
            radial-gradient(circle at 50% 40%, rgba(96, 165, 250, 0.08), transparent 55%),
            #0f172a;
    }

    .demo-hint {
        position: absolute;
        top: 1rem;
        left: 50%;
        transform: translateX(-50%);
        margin: 0;
        color: #64748b;
        font-size: 0.875rem;
        text-align: center;
        pointer-events: none;
        z-index: 1;
    }
</style>
