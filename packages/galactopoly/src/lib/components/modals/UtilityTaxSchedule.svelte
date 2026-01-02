<script lang="ts">
    interface Props {
        highlightedTaxRow: string | null;
    }

    let { highlightedTaxRow }: Props = $props();
</script>

<div class="section">
    <div class="section-title">
        <span class="mini-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
            </svg>
        </span>
        UtilityTax
    </div>
    <div class="kv">
        <div class="kv-row" class:highlighted={highlightedTaxRow === 'utility-1'}>
            <span class="k">1 Utility</span>
            <span class="v">4× Dice</span>
        </div>
        <div class="kv-row" class:highlighted={highlightedTaxRow === 'utility-2'}>
            <span class="k">2 Utilities</span>
            <span class="v">10× Dice</span>
        </div>
    </div>
    <div class="hint">
        Utility tax is based on the dice roll and owned utilities (non-mortgaged).
        For example, if you have one utility and someone lands on it after having rolled a 7, then they pay you $28.
    </div>
</div>

<style>
    .section {
        border-radius: 12px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.10);
        background: rgba(0, 0, 0, 0.16);
    }

    .section-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        font-size: 0.9rem;
        color: #f8fafc;
        margin-bottom: 8px;
        letter-spacing: 0.01em;
    }

    .kv {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .kv-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        padding: 4px 0;
        border-bottom: 1px dashed rgba(255, 255, 255, 0.10);
    }
    .kv-row:last-child {
        border-bottom: none;
    }
    .kv-row.highlighted {
        background: rgba(59, 130, 246, 0.15);
        border-radius: 6px;
        padding: 6px 8px;
        margin: 0 -8px;
        border-bottom: 1px solid rgba(59, 130, 246, 0.3);
    }
    .kv-row.highlighted .k,
    .kv-row.highlighted .v {
        color: #93c5fd;
        font-weight: 700;
    }

    .k {
        color: rgba(203, 213, 225, 0.95);
        font-size: 0.9rem;
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .v {
        color: #f8fafc;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .hint {
        margin-top: 8px;
        font-size: 0.82rem;
        color: rgba(148, 163, 184, 0.98);
        line-height: 1.25;
    }

    .mini-icon {
        width: 14px;
        height: 14px;
        display: inline-flex;
        color: rgba(226, 232, 240, 0.9);
    }
    .mini-icon :global(svg) {
        width: 14px;
        height: 14px;
    }
</style>

