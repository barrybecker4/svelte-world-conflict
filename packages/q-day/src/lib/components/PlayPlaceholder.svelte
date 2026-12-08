<script lang="ts">
    import type { QDayState } from '#lib/game/types.js';

    interface Props {
        state: QDayState;
    }

    let { state }: Props = $props();
</script>

<section class="placeholder" data-testid="game-interface" aria-label="Q-Day co-op placeholder">
    <h2>Migrate Before Q-Day</h2>
    <p>
        Co-op play is stubbed for Phase 0. Lobby, waiting room, and sync are wired; the migration reducer arrives in
        Phase 4.
    </p>
    <dl class="stats">
        <div>
            <dt>Epoch</dt>
            <dd data-testid="stub-epoch">{state.epoch}</dd>
        </div>
        <div>
            <dt>Quantum level</dt>
            <dd data-testid="stub-quantum-level">{state.quantumLevel}</dd>
        </div>
        <div>
            <dt>Phase</dt>
            <dd data-testid="stub-phase">{state.phase}</dd>
        </div>
    </dl>
</section>

<style>
    .placeholder {
        width: min(28rem, 100%);
        padding: 1.5rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 40%, transparent);
        border-radius: 0.75rem;
        background: color-mix(in srgb, var(--game-accent-900) 35%, transparent);
        text-align: center;
    }
    h2 {
        margin: 0 0 0.75rem;
        font-size: 1.25rem;
        color: var(--game-accent-300);
    }
    p {
        margin: 0 0 1rem;
        color: var(--color-text-muted, #94a3b8);
        line-height: 1.45;
    }
    .stats {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 0.75rem;
        margin: 0;
    }
    .stats div {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    dt {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--color-text-muted, #94a3b8);
    }
    dd {
        margin: 0;
        font-size: 1.125rem;
        font-weight: 600;
    }
</style>
