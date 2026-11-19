<script lang="ts">
    import type { TankState } from '#lib/game/entities/gameTypes.js';
    import { healthBarColor } from '#lib/game/rendering/healthBarColor.js';
    import { tankHealthPercent } from '#lib/game/ui/leaderboard.js';

    interface Props {
        tank: TankState;
        height?: string;
    }

    let { tank, height = '4px' }: Props = $props();

    const percent = $derived(tankHealthPercent(tank));
    const fillColor = $derived(healthBarColor(percent / 100));
</script>

<div class="hp-bar" style="height: {height}">
    <div class="hp-fill" style="width: {percent}%; background: {fillColor}"></div>
</div>

<style>
    .hp-bar {
        background: rgba(0, 0, 0, 0.35);
        border-radius: 2px;
        overflow: hidden;
    }

    .hp-fill {
        height: 100%;
        transition: width 0.15s;
    }
</style>
