<script lang="ts">
    import { Panel, Button } from 'shared-ui';
    import NewGameOptionsFields from '#lib/components/NewGameOptionsFields.svelte';
    import type { EndCondition, FirstToNTarget, HintLevel, TimedSeconds } from '#lib/game/types.js';

    interface Props {
        open: boolean;
        maxPlayers: number;
        endCondition: EndCondition;
        timedSeconds: TimedSeconds;
        firstToN: FirstToNTarget;
        hintLevel: HintLevel;
        error: string | null;
        onclose: () => void;
        oncreate: () => void;
    }

    let {
        open,
        maxPlayers = $bindable(),
        endCondition = $bindable(),
        timedSeconds = $bindable(),
        firstToN = $bindable(),
        hintLevel = $bindable(),
        error,
        onclose,
        oncreate
    }: Props = $props();
</script>

{#if open}
    <div
        class="dialog-backdrop"
        role="presentation"
        onclick={onclose}
        onkeydown={e => {
            if (e.key === 'Escape') onclose();
        }}
    >
        <div
            class="dialog-wrap"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-game-title"
            tabindex="-1"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
        >
            <Panel variant="dark" size="md" customClass="new-game-panel">
                <h2 id="new-game-title" class="dialog-title">Configure new game</h2>
                <p class="dialog-hint">Choose seats, how the game ends, and optional teaching hints.</p>
                <div class="dialog-fields">
                    <NewGameOptionsFields
                        bind:maxPlayers
                        bind:endCondition
                        bind:timedSeconds
                        bind:firstToN
                        bind:hintLevel
                    />
                </div>
                {#if error}
                    <p class="dialog-err">{error}</p>
                {/if}
                <div class="dialog-actions">
                    <Button variant="ghost" onclick={onclose}>Cancel</Button>
                    <Button variant="primary" onclick={oncreate}>Create Game</Button>
                </div>
            </Panel>
        </div>
    </div>
{/if}

<style>
    .dialog-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 50;
        padding: 1rem;
    }

    .dialog-wrap {
        width: min(100%, 24rem);
    }

    .dialog-title {
        font-size: 1.125rem;
        margin-bottom: 0.5rem;
    }

    .dialog-hint {
        font-size: 0.875rem;
        color: #a1a1aa;
        margin-bottom: 1rem;
    }

    .dialog-fields {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .dialog-err {
        color: #f87171;
        font-size: 0.875rem;
        margin-top: 0.75rem;
    }

    .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 1rem;
    }
</style>
