<script lang="ts">
    export interface LegendItem {
        label: string;
        color: string;
        pattern?: 'solid' | 'dashed' | 'dot';
    }

    interface Props {
        items: LegendItem[];
        testid?: string;
    }

    let { items, testid = 'plot-legend' }: Props = $props();
</script>

<ul class="legend" data-testid={testid} aria-label="Diagram legend">
    {#each items as item (item.label)}
        <li class="item">
            <span
                class="swatch"
                class:dashed={item.pattern === 'dashed'}
                class:dot={item.pattern === 'dot'}
                style="--swatch: {item.color}"
                aria-hidden="true"
            ></span>
            <span class="label">{item.label}</span>
        </li>
    {/each}
</ul>

<style>
    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem 1rem;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: 0.8rem;
        color: #cbd5e1;
    }

    .item {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
    }

    .swatch {
        width: 0.9rem;
        height: 0.9rem;
        border-radius: 0.15rem;
        background: var(--swatch);
        border: 1px solid color-mix(in srgb, var(--swatch) 70%, white);
        flex-shrink: 0;
    }

    .swatch.dashed {
        background: transparent;
        border: 2px dashed var(--swatch);
    }

    .swatch.dot {
        border-radius: 999px;
    }

    .label {
        font-weight: 500;
    }
</style>
