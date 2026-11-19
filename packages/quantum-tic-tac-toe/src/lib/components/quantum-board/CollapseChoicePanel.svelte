<script lang="ts">
    import type { CollapseOptionPreview, PlayerMark } from '#lib/game/types.js';
    import QuantumMarkGraphic from '#lib/components/QuantumMarkGraphic.svelte';

    interface Props {
        options: CollapseOptionPreview[];
        decidingMark: PlayerMark;
        onCollapse: (optionIndex: 0 | 1) => void;
    }

    let { options, decidingMark, onCollapse }: Props = $props();
</script>

<div class="collapse-pick">
    <p class="collapse-title">
        {#if decidingMark === 'X'}
            <strong class="mark-x">X</strong>,
        {:else}
            <strong class="mark-o">O</strong>,
        {/if}
        pick one outcome:
    </p>
    <div class="collapse-options">
        {#each options as opt}
            <div class="collapse-card">
                <p class="collapse-summary">{opt.summaryLine}</p>
                <div class="mini-board">
                    {#each opt.cellsAfter as c}
                        <div class="mini-cell">
                            {#if c.classical}
                                <QuantumMarkGraphic
                                    player={c.classical.player}
                                    moveId={c.classical.moveId}
                                    variant="classical"
                                    size="mini"
                                />
                            {:else}
                                <div class="spooky-stack">
                                    {#each c.spooky as s}
                                        <QuantumMarkGraphic
                                            player={s.player}
                                            moveId={s.moveId}
                                            variant="spooky"
                                            size="mini"
                                        />
                                    {/each}
                                </div>
                            {/if}
                        </div>
                    {/each}
                </div>
                <button type="button" class="collapse-btn" onclick={() => onCollapse(opt.index)}
                    >Use this outcome</button
                >
            </div>
        {/each}
    </div>
</div>

<style>
    .collapse-pick {
        width: 100%;
    }
    .collapse-title {
        margin: 0 0 0.5rem;
        font-size: 1rem;
    }
    .mark-x {
        color: #dc2626;
    }
    .mark-o {
        color: #2563eb;
    }
    .collapse-options {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
    }
    .collapse-card {
        border: 1px solid #475569;
        border-radius: 8px;
        padding: 0.5rem;
        background: #1e293b;
    }
    .collapse-summary {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    .mini-board {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        grid-template-rows: repeat(3, 1fr);
        gap: 2px;
        margin-bottom: 0.5rem;
        aspect-ratio: 1;
        width: 100%;
        max-width: 180px;
        margin-left: auto;
        margin-right: auto;
    }
    @media (min-width: 992px) {
        .mini-board {
            max-width: min(280px, 100%);
        }
    }
    @media (max-width: 520px) {
        .collapse-options {
            grid-template-columns: 1fr;
        }
        .mini-board {
            max-width: min(230px, 100%);
        }
    }
    .mini-cell {
        min-height: 0;
        width: 100%;
        height: 100%;
        background: #0f172a;
        border-radius: 3px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 2px;
        gap: 0;
        overflow: hidden;
        box-sizing: border-box;
    }
    .spooky-stack {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        min-height: 0;
        min-width: 0;
        overflow: hidden;
    }
    .spooky-stack :global(.mark-root.mini.spooky) {
        flex: 1 1 0;
        min-height: 0;
        min-width: 0;
        width: 100%;
        max-height: 100%;
        overflow: hidden;
    }
    .collapse-btn {
        width: 100%;
        min-height: 44px;
        padding: 0.65rem 0.4rem;
        border-radius: 6px;
        border: none;
        background: #3b82f6;
        color: white;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    .collapse-btn:hover {
        background: #2563eb;
    }
</style>
