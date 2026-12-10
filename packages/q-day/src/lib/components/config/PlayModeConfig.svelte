<script lang="ts">
    import { Button } from 'shared-ui';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS } from '#lib/game/constants.js';
    import {
        DIFFICULTY_PRESETS,
        UI_DEFAULT_DIFFICULTY,
        type Difficulty
    } from '#lib/core/coop/difficulty.js';
    import type { PlayMode } from './playModes.js';

    interface Props {
        busy?: boolean;
        error?: string | null;
        onBack: () => void;
        onSelectMode: (mode: Exclude<PlayMode, 'coop'>) => void;
        onCreateCoop: (maxPlayers: number, difficulty: Difficulty) => void | Promise<void>;
    }

    let { busy = false, error = null, onBack, onSelectMode, onCreateCoop }: Props = $props();

    let step = $state<'mode' | 'coop'>('mode');
    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let difficulty = $state<Difficulty>(UI_DEFAULT_DIFFICULTY);

    const modes: { id: PlayMode; title: string; blurb: string; testid: string }[] = [
        {
            id: 'campaign',
            title: 'Campaign',
            blurb: 'Eight short solo levels that introduce each scheme and attacker.',
            testid: 'mode-campaign'
        },
        {
            id: 'practice',
            title: 'Practice',
            blurb: 'Solo offline Migrate Before Q-Day — pick seed and difficulty there; Watch AI demo for an all-AI playback.',
            testid: 'mode-practice'
        },
        {
            id: 'lab',
            title: 'Lab',
            blurb: 'Free-play visuals and dials for every toy scheme. No timer.',
            testid: 'mode-lab'
        },
        {
            id: 'coop',
            title: 'Lobby co-op',
            blurb: 'Create a waiting room and migrate a shared portfolio with teammates or AI.',
            testid: 'mode-coop'
        }
    ];

    const difficultyOptions = (['easy', 'standard', 'hard'] as Difficulty[]).map(id => DIFFICULTY_PRESETS[id]);

    function choose(mode: PlayMode) {
        if (mode === 'coop') {
            step = 'coop';
            return;
        }
        onSelectMode(mode);
    }

    function decPlayers() {
        if (maxPlayers <= 2) return;
        maxPlayers -= 1;
    }

    function incPlayers() {
        if (maxPlayers >= MAX_PLAYERS) return;
        maxPlayers += 1;
    }
</script>

<div class="configure" data-testid="play-mode-config">
    {#if step === 'mode'}
        <header class="header">
            <h1>Choose how to play</h1>
            <p class="subtitle">Same TOY crypto — pick a mode to continue.</p>
        </header>

        <div class="mode-grid">
            {#each modes as mode (mode.id)}
                <button
                    type="button"
                    class="mode-card"
                    data-testid={mode.testid}
                    disabled={busy}
                    onclick={() => choose(mode.id)}
                >
                    <span class="mode-title">{mode.title}</span>
                    <span class="mode-blurb">{mode.blurb}</span>
                </button>
            {/each}
        </div>

        <div class="actions">
            <Button variant="ghost" onclick={onBack} disabled={busy} data-testid="config-back">Back</Button>
        </div>
    {:else}
        <header class="header">
            <div class="title-row">
                <h1>Lobby co-op</h1>
                <ToyBadge />
            </div>
            <p class="subtitle">Set room size and difficulty, then create a waiting room to invite teammates or add AI.</p>
        </header>

        {#if error}
            <p class="err" data-testid="config-error">{error}</p>
        {/if}

        <div class="coop-panel">
            <div class="stepper" data-testid="coop-player-count">
                <div class="label-row">
                    <span class="label" id="coop-players-label">Players</span>
                    <span class="range">2–{MAX_PLAYERS}</span>
                </div>
                <div class="controls" role="group" aria-labelledby="coop-players-label">
                    <button
                        type="button"
                        class="step-btn"
                        onclick={decPlayers}
                        disabled={busy || maxPlayers <= 2}
                        aria-label="Decrease players"
                    >
                        −
                    </button>
                    <span class="value" aria-live="polite">{maxPlayers}</span>
                    <button
                        type="button"
                        class="step-btn"
                        onclick={incPlayers}
                        disabled={busy || maxPlayers >= MAX_PLAYERS}
                        aria-label="Increase players"
                    >
                        +
                    </button>
                </div>
                <p class="hint">Empty seats can be filled with AI from the waiting room.</p>
            </div>

            <div class="difficulty" data-testid="config-difficulty">
                <span class="label" id="coop-diff-label">Difficulty</span>
                <div class="diff-row" role="group" aria-labelledby="coop-diff-label">
                    {#each difficultyOptions as preset (preset.id)}
                        <button
                            type="button"
                            class="diff-btn"
                            class:selected={difficulty === preset.id}
                            data-testid={`difficulty-${preset.id}`}
                            disabled={busy}
                            onclick={() => (difficulty = preset.id)}
                        >
                            <span class="diff-top">
                                <span class="diff-title">{preset.label}</span>
                                <span class="diff-cap">
                                    {preset.migrationsPerEpoch === null
                                        ? 'Uncapped'
                                        : `${preset.migrationsPerEpoch}/epoch`}
                                </span>
                            </span>
                            <span class="diff-blurb">{preset.blurb}</span>
                            <span class="diff-meta">
                                {preset.blockBytesPerEpoch.toLocaleString()} B/epoch · Q-Day at {preset.qDayThreshold}
                            </span>
                        </button>
                    {/each}
                </div>
            </div>
        </div>

        <div class="actions">
            <Button variant="ghost" onclick={() => (step = 'mode')} disabled={busy} data-testid="config-back">
                Back
            </Button>
            <Button
                variant="primary"
                onclick={() => onCreateCoop(maxPlayers, difficulty)}
                disabled={busy}
                data-testid="config-create-coop"
            >
                {busy ? 'Creating…' : 'Create waiting room'}
            </Button>
        </div>
    {/if}
</div>

<style>
    .configure {
        width: min(40rem, 100%);
        margin: 0 auto;
        padding: 1.5rem 1rem 2rem;
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
    }

    .header h1 {
        margin: 0 0 0.35rem;
        font-size: 1.75rem;
        color: #f1f5f9;
    }

    .subtitle {
        margin: 0;
        color: #94a3b8;
        line-height: 1.4;
    }

    .mode-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 0.65rem;
    }

    @media (min-width: 640px) {
        .mode-grid {
            grid-template-columns: 1fr 1fr;
        }
    }

    .mode-card {
        text-align: left;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        min-height: 5.5rem;
        padding: 0.9rem 1rem;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 88%, transparent);
        color: #e2e8f0;
        cursor: pointer;
        touch-action: manipulation;
    }

    .mode-card:hover:not(:disabled) {
        border-color: var(--game-accent-500);
        background: color-mix(in srgb, var(--game-accent-900) 35%, #0f172a);
    }

    .mode-card:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }

    .mode-card:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .mode-title {
        font-weight: 700;
        font-size: 1.05rem;
        color: var(--game-accent-200);
    }

    .mode-blurb {
        font-size: 0.875rem;
        color: #94a3b8;
        line-height: 1.35;
    }

    .coop-panel {
        padding: 1rem;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 88%, transparent);
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .stepper {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }

    .label-row {
        display: flex;
        align-items: baseline;
        gap: 0.4rem;
    }

    .label {
        font-weight: 600;
        color: #e2e8f0;
    }

    .range {
        font-size: 0.8rem;
        color: #64748b;
    }

    .controls {
        display: inline-flex;
        align-items: center;
        gap: 0.75rem;
    }

    .step-btn {
        width: 2.75rem;
        height: 2.75rem;
        border-radius: 0.4rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #f1f5f9;
        font-size: 1.25rem;
        cursor: pointer;
        touch-action: manipulation;
    }

    .step-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .step-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }

    .value {
        min-width: 1.5rem;
        text-align: center;
        font-size: 1.25rem;
        font-weight: 700;
        color: #f8fafc;
    }

    .hint {
        margin: 0.35rem 0 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }

    .difficulty {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .diff-row {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
    }

    .diff-btn {
        text-align: left;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        min-height: 44px;
        padding: 0.65rem 0.75rem;
        border-radius: 0.4rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #e2e8f0;
        cursor: pointer;
        touch-action: manipulation;
    }

    .diff-btn.selected {
        border-color: var(--game-accent-400);
        box-shadow: 0 0 0 1px var(--game-accent-500);
        background: color-mix(in srgb, var(--game-accent-900) 40%, #0f172a);
    }

    .diff-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }

    .diff-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .title-row {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        flex-wrap: wrap;
    }

    .diff-top {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.5rem;
    }

    .diff-cap {
        font-size: 0.74rem;
        font-weight: 700;
        color: var(--game-accent-300);
    }

    .diff-title {
        font-weight: 700;
        color: var(--game-accent-200);
    }

    .diff-blurb {
        font-size: 0.8rem;
        color: #94a3b8;
        line-height: 1.35;
    }

    .diff-meta {
        font-size: 0.74rem;
        color: #64748b;
        margin-top: 0.1rem;
    }

    .err {
        margin: 0;
        padding: 0.65rem 0.85rem;
        border-radius: 0.4rem;
        background: color-mix(in srgb, #7f1d1d 40%, transparent);
        border: 1px solid #b91c1c;
        color: #fecaca;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.65rem;
        align-items: center;
    }
</style>
