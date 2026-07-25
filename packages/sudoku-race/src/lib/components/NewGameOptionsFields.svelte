<script lang="ts">
    import type { Difficulty, GridSize, MistakeLimit, PlayMode } from '$lib/game/constants';
    import {
        DEFAULT_ALLOW_CELL_NOTES,
        DEFAULT_ALLOW_PENCIL_MARKS,
        DEFAULT_ALLOW_VALIDATION,
        DEFAULT_DIFFICULTY,
        DEFAULT_GRID_SIZE,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_MISTAKE_LIMIT,
        DEFAULT_PLAY_MODE,
        DEFAULT_SHOW_VALIDATION_REASONS,
        DIFFICULTIES,
        GRID_SIZES,
        MAX_PLAYERS,
        MISTAKE_LIMITS,
        MIN_PLAYERS
    } from '$lib/game/constants';

    interface Props {
        maxPlayers?: number;
        playMode?: PlayMode;
        difficulty?: Difficulty;
        gridSize?: GridSize;
        allowValidation?: boolean;
        showValidationReasons?: boolean;
        allowPencilMarks?: boolean;
        allowCellNotes?: boolean;
        mistakeLimit?: MistakeLimit;
    }

    let {
        maxPlayers = $bindable(DEFAULT_MAX_PLAYERS),
        playMode = $bindable(DEFAULT_PLAY_MODE),
        difficulty = $bindable(DEFAULT_DIFFICULTY),
        gridSize = $bindable(DEFAULT_GRID_SIZE),
        allowValidation = $bindable(DEFAULT_ALLOW_VALIDATION),
        showValidationReasons = $bindable(DEFAULT_SHOW_VALIDATION_REASONS),
        allowPencilMarks = $bindable(DEFAULT_ALLOW_PENCIL_MARKS),
        allowCellNotes = $bindable(DEFAULT_ALLOW_CELL_NOTES),
        mistakeLimit = $bindable(DEFAULT_MISTAKE_LIMIT)
    }: Props = $props();

    let activeTab = $state<'basic' | 'advanced'>('basic');

    function mistakeLimitLabel(limit: MistakeLimit): string {
        return limit === 0 ? 'Unlimited' : String(limit);
    }

    $effect(() => {
        if (!allowValidation) {
            showValidationReasons = false;
        }
    });
</script>

<div class="options">
    <div class="tab-list" role="tablist" aria-label="Game options">
        <button
            type="button"
            role="tab"
            id="sudoku-options-tab-basic"
            aria-selected={activeTab === 'basic'}
            aria-controls="sudoku-options-panel-basic"
            class="tab-btn"
            class:active={activeTab === 'basic'}
            data-testid="options-tab-basic"
            onclick={() => (activeTab = 'basic')}
        >
            Basic
        </button>
        <button
            type="button"
            role="tab"
            id="sudoku-options-tab-advanced"
            aria-selected={activeTab === 'advanced'}
            aria-controls="sudoku-options-panel-advanced"
            class="tab-btn"
            class:active={activeTab === 'advanced'}
            data-testid="options-tab-advanced"
            onclick={() => (activeTab = 'advanced')}
        >
            Advanced
        </button>
    </div>

    {#if activeTab === 'basic'}
        <div
            id="sudoku-options-panel-basic"
            role="tabpanel"
            aria-labelledby="sudoku-options-tab-basic"
            class="tab-panel"
        >
            <label class="flex flex-col gap-1">
                <span class="text-sm text-[var(--color-text-muted)]">Players (including you)</span>
                <input
                    type="number"
                    min={MIN_PLAYERS}
                    max={MAX_PLAYERS}
                    bind:value={maxPlayers}
                    class="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
                    data-testid="max-players-input"
                />
            </label>

            <label class="flex flex-col gap-1">
                <span class="text-sm text-[var(--color-text-muted)]">Play mode</span>
                <select
                    bind:value={playMode}
                    class="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
                    data-testid="play-mode-select"
                >
                    <option value="competitive">Competitive — race to finish first</option>
                    <option value="collaborative">Collaborative — one shared board</option>
                </select>
            </label>

            <label class="flex flex-col gap-1">
                <span class="text-sm text-[var(--color-text-muted)]">Grid size</span>
                <select
                    bind:value={gridSize}
                    class="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
                    data-testid="grid-size-select"
                >
                    {#each GRID_SIZES as size}
                        <option value={size}>{size}×{size}</option>
                    {/each}
                </select>
            </label>

            <label class="flex flex-col gap-1">
                <span class="text-sm text-[var(--color-text-muted)]">Difficulty</span>
                <select
                    bind:value={difficulty}
                    class="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
                    data-testid="difficulty-select"
                >
                    {#each DIFFICULTIES as level}
                        <option value={level}>{level.charAt(0).toUpperCase() + level.slice(1)}</option>
                    {/each}
                </select>
            </label>
        </div>
    {:else}
        <div
            id="sudoku-options-panel-advanced"
            role="tabpanel"
            aria-labelledby="sudoku-options-tab-advanced"
            class="tab-panel"
        >
            <label class="flex items-center gap-2">
                <input
                    type="checkbox"
                    bind:checked={allowValidation}
                    data-testid="allow-validation-checkbox"
                />
                <span class="text-sm">Auto-validate guesses (highlight correct / wrong)</span>
            </label>

            {#if allowValidation}
                <label class="flex items-center gap-2 pl-6">
                    <input
                        type="checkbox"
                        bind:checked={showValidationReasons}
                        data-testid="show-validation-reasons-checkbox"
                    />
                    <span class="text-sm">Explain incorrect cells (row / column / box conflicts)</span>
                </label>
            {/if}

            <label class="flex flex-col gap-1">
                <span
                    class="w-fit cursor-help text-sm text-[var(--color-text-muted)] underline decoration-dotted decoration-[var(--color-text-muted)]"
                    title="If a player makes more than this many invalid guesses, they are out."
                >
                    Max incorrect guesses
                </span>
                <select
                    value={mistakeLimit}
                    onchange={e => {
                        mistakeLimit = Number(e.currentTarget.value) as MistakeLimit;
                    }}
                    class="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
                    data-testid="mistake-limit-select"
                    title="If a player makes more than this many invalid guesses, they are out."
                >
                    {#each MISTAKE_LIMITS as limit}
                        <option value={limit}>{mistakeLimitLabel(limit)}</option>
                    {/each}
                </select>
            </label>

            <label class="flex items-center gap-2">
                <input
                    type="checkbox"
                    bind:checked={allowPencilMarks}
                    data-testid="allow-pencil-marks-checkbox"
                />
                <span class="text-sm">Show candidates (possible values in empty cells, client-only)</span>
            </label>

            <label class="flex items-center gap-2">
                <input
                    type="checkbox"
                    bind:checked={allowCellNotes}
                    data-testid="allow-cell-notes-checkbox"
                />
                <span class="text-sm">Allow cell notes (private scratch text on empty cells)</span>
            </label>
        </div>
    {/if}
</div>

<style>
    .options {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .tab-list {
        display: flex;
        gap: 0.35rem;
        border-bottom: 1px solid var(--color-border, #3f3f46);
        padding-bottom: 0.25rem;
    }

    .tab-btn {
        flex: 1;
        padding: 0.45rem 0.55rem;
        font-size: 0.875rem;
        font-weight: 500;
        color: var(--color-text-muted, #a1a1aa);
        border: 1px solid transparent;
        border-bottom: none;
        border-radius: 0.375rem 0.375rem 0 0;
        background: transparent;
        cursor: pointer;
    }

    .tab-btn:hover {
        color: var(--color-text, #e4e4e7);
        background: color-mix(in srgb, var(--color-surface, #27272a) 80%, transparent);
    }

    .tab-btn.active {
        color: var(--game-accent-primary, #34d399);
        border-color: var(--color-border, #3f3f46);
        background: var(--color-surface, #27272a);
    }

    .tab-panel {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
</style>
