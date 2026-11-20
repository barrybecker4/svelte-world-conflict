<script lang="ts">
    import type { AttrValue } from '#lib/game/types.js';
    import { hueColor, hueGlow } from '#lib/theme.js';

    interface Props {
        glyph: AttrValue;
        hue: AttrValue;
        fill: AttrValue;
        sizePx: number;
    }

    let { glyph, hue, fill, sizePx }: Props = $props();

    const color = $derived(hueColor(hue));
    const glow = $derived(hueGlow(hue));
    const isSolid = $derived(fill === 0);
    const isStriped = $derived(fill === 1);
    const shapeFill = $derived(isSolid ? color : isStriped ? `url(#hatch-${hue})` : 'none');
</script>

<svg
    class="pip"
    viewBox="0 0 64 64"
    width={sizePx}
    height={sizePx}
    overflow="visible"
    aria-hidden="true"
    style:filter="drop-shadow(0 0 7px {glow})"
>
    {#if glyph === 0}
        <path d="M32 7 L58 55 L6 55 Z" fill={shapeFill} stroke={color} stroke-width="5" stroke-linejoin="round" />
    {:else if glyph === 1}
        <rect x="7" y="7" width="50" height="50" rx="11" fill={shapeFill} stroke={color} stroke-width="5" />
    {:else}
        <circle cx="32" cy="32" r="26" fill={shapeFill} stroke={color} stroke-width="5" />
    {/if}
</svg>

<style>
    .pip {
        display: block;
        flex-shrink: 0;
    }
</style>
