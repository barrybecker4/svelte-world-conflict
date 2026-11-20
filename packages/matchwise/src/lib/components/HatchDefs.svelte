<script lang="ts">
    import { HATCH_NEUTRAL, NEON_HUE_COLORS } from '#lib/theme.js';
</script>

<!--
  Hidden SVG defs for hatch pattern fills. Must stay in the document (not display:none)
  or pattern url(#hatch-*) references break.
-->
<svg width="0" height="0" style="position: absolute" aria-hidden="true">
    <defs>
        {#each NEON_HUE_COLORS as color, i (i)}
            <pattern id="hatch-{i}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="3.2" height="7" fill={color} />
            </pattern>
        {/each}
        <pattern id="hatch-w" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="3.2" height="7" fill={HATCH_NEUTRAL} />
        </pattern>
    </defs>
</svg>
