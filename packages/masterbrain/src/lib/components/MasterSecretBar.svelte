<script lang="ts">
    import { Button } from 'shared-ui';
    import { PALETTE } from '$lib/game/constants';
    import type { ColorIndex, GameOptions } from '$lib/game/types';
    import PegRow from './PegRow.svelte';

    interface Props {
        options: GameOptions;
        secret: ColorIndex[];
        locked: boolean;
        canEdit: boolean;
        busy?: boolean;
        onLock: (pegs: ColorIndex[]) => void | Promise<void>;
    }

    let { options, secret, locked, canEdit, busy = false, onLock }: Props = $props();

    let hidden = $state(true);
    let draft = $state<(ColorIndex | null)[]>([]);
    let selected = $state(0);

    $effect(() => {
        if (locked && secret.length === options.positions) {
            draft = [...secret];
        } else if (draft.length !== options.positions) {
            draft = Array.from({ length: options.positions }, () => null);
        }
    });

    const complete = $derived(draft.every(p => p !== null));

    function paint(i: number, c: ColorIndex) {
        if (!canEdit || locked || busy) return;
        draft = draft.map((p, idx) => (idx === i ? c : p));
        selected = Math.min(i + 1, options.positions - 1);
    }
</script>

<div class="secret-bar" data-testid="secret-bar">
    <div class="label">
        Secret
        {#if !locked}
            <span class="unlocked" data-testid="secret-unlocked">Not locked</span>
        {:else}
            <span class="locked" data-testid="secret-locked">Locked</span>
        {/if}
    </div>

    {#if locked}
        {#if hidden}
            <div class="hidden-row" aria-hidden="true">
                {#each secret as _, i (i)}
                    <span class="dot">?</span>
                {/each}
            </div>
        {:else}
            <PegRow pegs={secret} />
        {/if}
        <Button variant="ghost" onclick={() => (hidden = !hidden)} data-testid="toggle-secret">
            {hidden ? 'Show' : 'Hide'}
        </Button>
    {:else if canEdit}
        <div class="draft">
            {#each draft as peg, i (i)}
                <button
                    type="button"
                    class="slot"
                    class:active={selected === i}
                    style={peg === null ? undefined : `background:${PALETTE[peg]}`}
                    onclick={() => (selected = i)}
                    aria-label={`Secret position ${i + 1}`}
                ></button>
            {/each}
        </div>
        <div class="palette">
            {#each Array.from({ length: options.numColors }, (_, i) => i) as c (c)}
                <button
                    type="button"
                    class="swatch"
                    style={`background:${PALETTE[c]}`}
                    onclick={() => paint(selected, c)}
                    aria-label={`Color ${c}`}
                ></button>
            {/each}
        </div>
        <Button
            variant="primary"
            disabled={!complete || busy}
            onclick={() => onLock(draft as ColorIndex[])}
            data-testid="lock-secret"
        >
            Lock secret
        </Button>
    {:else}
        <p class="wait">Waiting for Master to lock the secret…</p>
    {/if}
</div>

<style>
    .secret-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
        padding: 0.75rem 1rem;
        border-bottom: 1px solid rgb(148 163 184 / 0.25);
        background: rgb(15 23 42 / 0.65);
    }
    .label {
        font-weight: 700;
        display: flex;
        gap: 0.5rem;
        align-items: center;
    }
    .unlocked {
        color: #fbbf24;
        font-size: 0.75rem;
        font-weight: 600;
    }
    .locked {
        color: #4ade80;
        font-size: 0.75rem;
        font-weight: 600;
    }
    .draft,
    .palette,
    .hidden-row {
        display: flex;
        gap: 0.35rem;
    }
    .slot,
    .swatch,
    .dot {
        width: 1.75rem;
        height: 1.75rem;
        border-radius: 999px;
        border: 2px solid rgb(148 163 184 / 0.4);
    }
    .slot.active {
        outline: 2px solid var(--game-accent-500, #38bdf8);
    }
    .dot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: #1e293b;
        font-size: 0.75rem;
        color: #94a3b8;
    }
    .wait {
        margin: 0;
        color: #94a3b8;
        font-size: 0.9rem;
    }
</style>
