<script lang="ts">
    import { Button } from 'shared-ui';
    import type { ColorIndex, GameOptions } from '#lib/game/types.js';
    import ColorSlotPicker from '../color-picker/ColorSlotPicker.svelte';
    import PegRow from '../guess-board/PegRow.svelte';

    interface Props {
        options: GameOptions;
        secret: ColorIndex[];
        locked: boolean;
        canEdit: boolean;
        busy?: boolean;
        forceReveal?: boolean;
        onLock: (pegs: ColorIndex[]) => void | Promise<void>;
    }

    let { options, secret, locked, canEdit, busy = false, forceReveal = false, onLock }: Props =
        $props();

    let hidden = $state(true);
    let draft = $state<(ColorIndex | null)[]>([]);

    $effect(() => {
        if (locked && secret.length === options.positions) {
            draft = [...secret];
        } else if (draft.length !== options.positions) {
            draft = Array.from({ length: options.positions }, () => null);
        }
    });

    const complete = $derived(draft.every(p => p !== null));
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
        {#if forceReveal || !hidden}
            <PegRow pegs={secret} />
        {:else}
            <div class="hidden-row" aria-hidden="true">
                {#each secret as _, i (i)}
                    <span class="dot">?</span>
                {/each}
            </div>
        {/if}
        {#if !forceReveal && canEdit}
            <Button variant="ghost" onclick={() => (hidden = !hidden)} data-testid="toggle-secret">
                {hidden ? 'Show' : 'Hide'}
            </Button>
        {/if}
    {:else if canEdit}
        <ColorSlotPicker
            positions={options.positions}
            numColors={options.numColors}
            value={draft}
            disabled={!canEdit || locked}
            {busy}
            testidPrefix="secret"
            onChange={v => (draft = v)}
        />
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
    .hidden-row {
        display: flex;
        gap: 0.35rem;
    }
    .dot {
        width: 1.75rem;
        height: 1.75rem;
        border-radius: 999px;
        border: 2px solid rgb(148 163 184 / 0.4);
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
