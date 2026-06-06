<script lang="ts">
    import type { GameRecord, TheaterRollEntry } from '@dnd/game-core/types';
    import D20Die from './D20Die.svelte';

    interface Props {
        entry: TheaterRollEntry;
        game: GameRecord;
        animate?: boolean;
    }

    let { entry, game, animate = true }: Props = $props();

    const actorColor = $derived.by(() => {
        if (entry.actorSheetId) {
            const sheet = game.dnd.sheets[entry.actorSheetId];
            if (sheet) {
                const player = game.players.find((p) => p.slotIndex === sheet.ownerSlot);
                if (player?.color) return player.color;
            }
        }
        return '#78716c';
    });

    const kindLabel = $derived.by(() => {
        switch (entry.kind) {
            case 'attack':
                return 'Attack';
            case 'save':
                return 'Save';
            case 'check':
                return 'Check';
            case 'damage':
                return 'Damage';
        }
    });

    const outcome = $derived.by((): { text: string; tone: 'good' | 'bad' | 'neutral' } | null => {
        if (entry.skipped) return { text: 'Skipped', tone: 'neutral' };
        if (entry.kind === 'damage') {
            if (entry.total <= 0) return null;
            return { text: `${entry.total} dmg`, tone: 'bad' };
        }
        if (entry.hit !== undefined) {
            return entry.hit
                ? { text: 'Hit', tone: 'good' }
                : { text: 'Miss', tone: 'bad' };
        }
        if (entry.success !== undefined) {
            return entry.success
                ? { text: 'Success', tone: 'good' }
                : { text: 'Fail', tone: 'bad' };
        }
        return null;
    });

    const rollSummary = $derived.by(() => {
        if (entry.kind === 'damage') {
            if (entry.skipped) return '';
            return entry.expression ? `${entry.expression} = ${entry.total}` : String(entry.total);
        }
        const mod = entry.modifier >= 0 ? `+${entry.modifier}` : String(entry.modifier);
        return `${entry.natural ?? '?'} ${mod} = ${entry.total}`;
    });
</script>

<div class="roll-entry" class:crit={entry.flair === 'crit'} class:fumble={entry.flair === 'fumble'}>
    <span class="actor-dot" style:background={actorColor} aria-hidden="true"></span>
    <div class="roll-body">
        <div class="roll-header">
            <span class="actor-name">{entry.actorName}</span>
            <span class="kind-label">{kindLabel}</span>
        </div>
        {#if entry.targetName}
            <span class="target">→ {entry.targetName}</span>
        {/if}
        <div class="roll-detail">
            {#if entry.kind === 'damage'}
                <span class="damage-expr">{rollSummary}</span>
            {:else}
                <D20Die value={entry.natural} flair={entry.flair} {animate} />
                <span class="roll-math">{rollSummary}</span>
            {/if}
            {#if outcome}
                <span class="outcome" class:good={outcome.tone === 'good'} class:bad={outcome.tone === 'bad'}>
                    {outcome.text}
                </span>
            {/if}
        </div>
    </div>
</div>

<style>
    .roll-entry {
        display: flex;
        gap: 0.5rem;
        padding: 0.4rem 0.35rem;
        border-radius: 0.375rem;
        animation: entry-in 0.25s ease-out;
    }

    .roll-entry.crit {
        background: rgba(217, 119, 6, 0.08);
    }

    .roll-entry.fumble {
        background: rgba(127, 29, 29, 0.12);
    }

    .actor-dot {
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 9999px;
        margin-top: 0.35rem;
        flex-shrink: 0;
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.15);
    }

    .roll-body {
        min-width: 0;
        flex: 1;
    }

    .roll-header {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0.35rem;
    }

    .actor-name {
        font-size: 0.8rem;
        font-weight: 600;
        color: #e7e5e4;
    }

    .kind-label {
        font-size: 0.65rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #78716c;
    }

    .target {
        display: block;
        font-size: 0.7rem;
        color: #a8a29e;
        margin-top: 0.1rem;
    }

    .roll-detail {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.4rem;
        margin-top: 0.25rem;
    }

    .roll-math,
    .damage-expr {
        font-size: 0.75rem;
        font-variant-numeric: tabular-nums;
        color: #d6d3d1;
    }

    .outcome {
        font-size: 0.65rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        padding: 0.1rem 0.35rem;
        border-radius: 0.25rem;
        background: rgba(120, 113, 108, 0.25);
        color: #a8a29e;
    }

    .outcome.good {
        background: rgba(22, 163, 74, 0.2);
        color: #86efac;
    }

    .outcome.bad {
        background: rgba(220, 38, 38, 0.18);
        color: #fca5a5;
    }

    @keyframes entry-in {
        from {
            opacity: 0;
            transform: translateY(4px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }
</style>
