<script lang="ts">
    import { Button } from 'shared-ui';
    import type { CreateGameSeat } from '$lib/GameApiClient';
    import type { AiDifficulty } from '$lib/game/types';
    import {
        DEFAULT_TURN_SECONDS,
        MAX_TURN_SECONDS,
        MIN_TURN_SECONDS,
        TURN_SECONDS_STEP
    } from '$lib/game/constants';
    import { formatTimer } from '$lib/game/timer';
    import {
        buildCreateGameSeats,
        otherSlotIndex,
        setAiDifficulty as setSlotAiDifficulty,
        setOpponentMode as setSlotOpponentMode,
        slotSummary,
        type LocalSlot
    } from './gameConfigurationSlots';

    interface Props {
        playerName: string;
        busy?: boolean;
        error?: string | null;
        onBack: () => void;
        onCreate: (seats: CreateGameSeat[], turnSeconds: number) => void | Promise<void>;
    }

    let { playerName, busy = false, error = null, onBack, onCreate }: Props = $props();

    let slots = $state<LocalSlot[]>([{ kind: 'human' }, { kind: 'ai', difficulty: 'medium' }]);
    let turnSeconds = $state(DEFAULT_TURN_SECONDS);

    const otherIndex = $derived(otherSlotIndex(slots));
    const opponentMode = $derived(slots[otherIndex].kind === 'open' ? 'open' : 'ai');
    const turnLabel = $derived(formatTimer(turnSeconds));

    function setOpponentMode(mode: 'open' | 'ai') {
        slots = setSlotOpponentMode(slots, mode);
    }

    function setAiDifficulty(d: AiDifficulty) {
        slots = setSlotAiDifficulty(slots, d);
    }

    function swapSlots() {
        slots = [slots[1], slots[0]];
    }

    let dragFrom = $state<number | null>(null);

    function handleSubmit() {
        if (!playerName.trim()) return;
        onCreate(buildCreateGameSeats(slots, playerName), turnSeconds);
    }

    function slotTitle(idx: number) {
        return idx === 0 ? 'Amber — moves first' : 'Cyan — moves second';
    }

    function summaryFor(s: LocalSlot) {
        return slotSummary(s, playerName);
    }
</script>

<div class="configure-page">
    <header class="header">
        <h1>New game</h1>
        <p class="sub">Drag cards to swap who moves first. The other seat is an open chair or a computer.</p>
    </header>

    {#if error}
        <p class="err">{error}</p>
    {/if}

    <div class="seat-row" role="list" aria-label="Player slots">
        {#each slots as slot, idx (idx)}
            <div
                class="seat-card"
                class:dragging={dragFrom === idx}
                role="listitem"
                draggable="true"
                ondragstart={e => {
                    dragFrom = idx;
                    e.dataTransfer?.setData('text/plain', String(idx));
                    e.dataTransfer!.effectAllowed = 'move';
                }}
                ondragend={() => {
                    dragFrom = null;
                }}
                ondragover={e => e.preventDefault()}
                ondrop={e => {
                    e.preventDefault();
                    const from = Number(e.dataTransfer?.getData('text/plain'));
                    if ((from === 0 || from === 1) && from !== idx) swapSlots();
                    dragFrom = null;
                }}
            >
                <div class="drag-hint" aria-hidden="true">⠿</div>
                <div class="seat-head">{slotTitle(idx)}</div>
                <div class="seat-body">
                    {#if slot.kind === 'human'}
                        <span class="name">{playerName.trim() || 'You'}</span>
                        <span class="tag">You</span>
                    {:else if slot.kind === 'open'}
                        <span class="name">Waiting for a human</span>
                    {:else}
                        <span class="name">Computer</span>
                    {/if}
                </div>
                <p class="summary">{summaryFor(slot)}</p>
            </div>
        {/each}
    </div>

    <section class="opponent-section" aria-labelledby="opp-heading">
        <h2 id="opp-heading">Other seat</h2>
        <div class="mode-row">
            <label class="radio">
                <input
                    type="radio"
                    name="opp"
                    checked={opponentMode === 'open'}
                    onchange={() => setOpponentMode('open')}
                />
                Open (human joins later)
            </label>
            <label class="radio">
                <input
                    type="radio"
                    name="opp"
                    data-testid="opponent-ai"
                    checked={opponentMode === 'ai'}
                    onchange={() => setOpponentMode('ai')}
                />
                AI player
            </label>
        </div>
        {#if opponentMode === 'ai'}
            <label class="diff-label">
                Difficulty
                <select
                    class="diff-select"
                    data-testid="ai-difficulty"
                    value={slots[otherIndex].kind === 'ai' ? slots[otherIndex].difficulty : 'medium'}
                    onchange={e => setAiDifficulty(e.currentTarget.value as AiDifficulty)}
                >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                </select>
            </label>
        {/if}
    </section>

    <section class="timer-section" aria-labelledby="timer-heading">
        <h2 id="timer-heading">Turn timer</h2>
        <p class="timer-hint">Each player must finish their pawn move and wall within this time or lose.</p>
        <label class="timer-label" for="turn-timer">
            Time per turn
            <span class="timer-value">{turnLabel}</span>
        </label>
        <input
            id="turn-timer"
            class="timer-slider"
            type="range"
            min={MIN_TURN_SECONDS}
            max={MAX_TURN_SECONDS}
            step={TURN_SECONDS_STEP}
            value={turnSeconds}
            data-testid="turn-timer-slider"
            oninput={e => (turnSeconds = Number(e.currentTarget.value))}
        />
        <div class="timer-bounds" aria-hidden="true">
            <span>30s</span>
            <span>3m</span>
        </div>
    </section>

    <div class="actions">
        <Button variant="secondary" onclick={onBack} disabled={busy}>Back</Button>
        <Button
            variant="primary"
            data-testid="create-game"
            onclick={handleSubmit}
            disabled={busy || !playerName.trim()}
        >
            {busy ? 'Creating…' : 'Create Game'}
        </Button>
    </div>
</div>

<style>
    .configure-page {
        flex: 1 0 auto;
        min-height: 100%;
        box-sizing: border-box;
        padding: 1.25rem;
        max-width: 42rem;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
    }
    .header h1 {
        margin: 0 0 0.35rem;
        font-size: 1.65rem;
    }
    .sub {
        margin: 0;
        color: #94a3b8;
        font-size: 0.95rem;
        line-height: 1.45;
    }
    .err {
        margin: 0;
        color: #fca5a5;
        font-size: 0.9rem;
    }
    .seat-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
    }
    .seat-card {
        border: 1px solid #334155;
        border-radius: 0.75rem;
        padding: 0.85rem;
        background: #1e293b;
        cursor: grab;
    }
    .seat-card.dragging {
        opacity: 0.6;
    }
    .drag-hint {
        color: #64748b;
        font-size: 0.8rem;
    }
    .seat-head {
        font-size: 0.8rem;
        color: #94a3b8;
        margin-bottom: 0.35rem;
    }
    .seat-body {
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
        align-items: baseline;
    }
    .name {
        font-weight: 600;
    }
    .tag {
        font-size: 0.75rem;
        color: var(--game-accent-soft);
    }
    .summary {
        margin: 0.4rem 0 0;
        color: #cbd5e1;
        font-size: 0.85rem;
    }
    .opponent-section h2 {
        margin: 0 0 0.5rem;
        font-size: 1rem;
    }
    .mode-row {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }
    .radio {
        display: flex;
        gap: 0.45rem;
        align-items: center;
        min-height: 44px;
    }
    .diff-label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-top: 0.75rem;
        color: #cbd5e1;
    }
    .diff-select {
        min-height: 44px;
        border-radius: 0.5rem;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid #334155;
        padding: 0.4rem 0.6rem;
    }
    .diff-select:focus-visible,
    .radio input:focus-visible,
    .timer-slider:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 3px;
    }
    .timer-section h2 {
        margin: 0 0 0.35rem;
        font-size: 1rem;
    }
    .timer-hint {
        margin: 0 0 0.75rem;
        color: #94a3b8;
        font-size: 0.85rem;
        line-height: 1.4;
    }
    .timer-label {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        color: #cbd5e1;
        margin-bottom: 0.5rem;
    }
    .timer-value {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-soft);
    }
    .timer-slider {
        width: 100%;
        min-height: 44px;
        accent-color: var(--game-accent);
    }
    .timer-bounds {
        display: flex;
        justify-content: space-between;
        color: #64748b;
        font-size: 0.75rem;
        margin-top: -0.25rem;
    }
    .actions {
        display: flex;
        gap: 0.75rem;
        justify-content: flex-end;
    }
</style>
