<script lang="ts">
    import { HATCH_NEUTRAL } from '#lib/theme.js';
</script>

<div class="fill-legend" data-testid="fill-styles-legend">
    <p class="legend-label">Fill styles</p>
    <ul class="legend-items">
        <li>
            <svg class="swatch" viewBox="0 0 30 30" width="30" height="30" aria-hidden="true">
                <circle cx="15" cy="15" r="12" fill={HATCH_NEUTRAL} stroke={HATCH_NEUTRAL} stroke-width="2" />
            </svg>
            <span>Solid</span>
        </li>
        <li>
            <svg class="swatch" viewBox="0 0 30 30" width="30" height="30" aria-hidden="true">
                <circle cx="15" cy="15" r="12" fill="url(#hatch-w)" stroke={HATCH_NEUTRAL} stroke-width="2" />
            </svg>
            <span>Striped</span>
        </li>
        <li>
            <svg class="swatch" viewBox="0 0 30 30" width="30" height="30" aria-hidden="true">
                <circle cx="15" cy="15" r="12" fill="none" stroke={HATCH_NEUTRAL} stroke-width="2" />
            </svg>
            <span>Open</span>
        </li>
    </ul>
</div>

<style>
    .fill-legend {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .legend-label {
        margin: 0;
        font-size: 12px;
        font-weight: 500;
        letter-spacing: 1.4px;
        text-transform: uppercase;
        color: var(--neon-text-secondary, #a3afd0);
    }

    .legend-items {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    li {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 12px;
        color: var(--neon-text-primary, #f4f6ff);
    }

    .swatch {
        flex-shrink: 0;
        overflow: visible;
    }
</style>
