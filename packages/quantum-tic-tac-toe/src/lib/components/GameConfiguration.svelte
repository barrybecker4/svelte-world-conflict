<script lang="ts">
    import { Button } from 'shared-ui';
    import type { CreateGameSeat } from '$lib/GameApiClient';
    import type { AiDifficulty } from '$lib/game/types';

    type LocalSlot =
        | { kind: 'human' }
        | { kind: 'open' }
        | { kind: 'ai'; difficulty: AiDifficulty };

    interface Props {
        playerName: string;
        busy?: boolean;
        error?: string | null;
        onBack: () => void;
        onCreate: (seats: CreateGameSeat[]) => void | Promise<void>;
    }

    let { playerName, busy = false, error = null, onBack, onCreate }: Props = $props();

    let slots = $state<LocalSlot[]>([{ kind: 'human' }, { kind: 'ai', difficulty: 'medium' }]);

    const otherIndex = $derived(slots[0].kind === 'human' ? 1 : 0);
    const opponentMode = $derived(slots[otherIndex].kind === 'open' ? 'open' : 'ai');

    function setOpponentMode(mode: 'open' | 'ai') {
        const i = otherIndex;
        const next = [...slots] as LocalSlot[];
        if (mode === 'open') {
            next[i] = { kind: 'open' };
        } else {
            const prev = next[i];
            const diff: AiDifficulty = prev.kind === 'ai' ? prev.difficulty : 'medium';
            next[i] = { kind: 'ai', difficulty: diff };
        }
        slots = next;
    }

    function setAiDifficulty(d: AiDifficulty) {
        const i = otherIndex;
        if (slots[i].kind !== 'ai') return;
        const next = [...slots] as LocalSlot[];
        next[i] = { kind: 'ai', difficulty: d };
        slots = next;
    }

    function swapSlots() {
        slots = [slots[1], slots[0]];
    }

    let dragFrom = $state<number | null>(null);

    function buildSeats(): CreateGameSeat[] {
        return slots.map((s) => {
            if (s.kind === 'human') return { kind: 'human', name: playerName.trim() };
            if (s.kind === 'open') return { kind: 'open' };
            return { kind: 'ai', difficulty: s.difficulty };
        });
    }

    function handleSubmit() {
        if (!playerName.trim()) return;
        onCreate(buildSeats());
    }

    function slotTitle(idx: number) {
        return idx === 0 ? 'X — moves first' : 'O — moves second';
    }

    function slotSummary(s: LocalSlot) {
        if (s.kind === 'human') return playerName.trim() || 'You';
        if (s.kind === 'open') return 'Open seat';
        const label =
            s.difficulty === 'easy'
                ? 'Easy'
                : s.difficulty === 'medium'
                  ? 'Medium'
                  : s.difficulty === 'hard'
                    ? 'Hard'
                    : 'Very hard';
        return `AI (${label})`;
    }
</script>

<div class="configure-page">
    <header class="header">
        <h1>New game</h1>
        <p class="sub">Drag cards to swap who plays X and O. Choose a human open seat or an AI opponent.</p>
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
                ondragstart={(e) => {
                    dragFrom = idx;
                    e.dataTransfer?.setData('text/plain', String(idx));
                    e.dataTransfer!.effectAllowed = 'move';
                }}
                ondragend={() => {
                    dragFrom = null;
                }}
                ondragover={(e) => e.preventDefault()}
                ondrop={(e) => {
                    e.preventDefault();
                    const from = Number(e.dataTransfer?.getData('text/plain'));
                    if (from === 0 || from === 1) {
                        if (from !== idx) swapSlots();
                    }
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
                <p class="summary">{slotSummary(slot)}</p>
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
                    value={slots[otherIndex].kind === 'ai' ? slots[otherIndex].difficulty : 'medium'}
                    onchange={(e) => setAiDifficulty(e.currentTarget.value as AiDifficulty)}
                >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                    <option value="very_hard">Very hard</option>
                </select>
            </label>
        {/if}
    </section>

    <div class="actions">
        <Button variant="secondary" onclick={onBack} disabled={busy}>Back</Button>
        <Button variant="primary" onclick={handleSubmit} disabled={busy || !playerName.trim()}>
            {busy ? 'Creating…' : 'Create game'}
        </Button>
    </div>
</div>

<style>
    .configure-page {
        min-height: 100vh;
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
        gap: 1rem;
    }
    @media (max-width: 520px) {
        .seat-row {
            grid-template-columns: 1fr;
        }
    }
    .seat-card {
        background: rgba(30, 41, 59, 0.75);
        border: 1px solid #475569;
        border-radius: 10px;
        padding: 0.85rem 1rem 1rem;
        cursor: grab;
        transition:
            border-color 0.15s,
            opacity 0.15s;
    }
    .seat-card.dragging {
        opacity: 0.65;
        border-color: #38bdf8;
    }
    .drag-hint {
        float: right;
        color: #64748b;
        font-size: 1rem;
        line-height: 1;
        user-select: none;
    }
    .seat-head {
        font-size: 0.75rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #94a3b8;
        margin-bottom: 0.5rem;
    }
    .seat-body {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    .name {
        font-weight: 700;
        font-size: 1.05rem;
        color: #f1f5f9;
    }
    .tag {
        font-size: 0.7rem;
        font-weight: 600;
        background: #2563eb;
        color: #fff;
        padding: 0.15rem 0.45rem;
        border-radius: 999px;
    }
    .summary {
        margin: 0.65rem 0 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    .opponent-section {
        border-top: 1px solid #334155;
        padding-top: 1rem;
    }
    .opponent-section h2 {
        margin: 0 0 0.65rem;
        font-size: 1rem;
        color: #e2e8f0;
    }
    .mode-row {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
    }
    .radio {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.95rem;
        color: #cbd5e1;
        cursor: pointer;
    }
    .diff-label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-top: 0.75rem;
        font-size: 0.9rem;
        color: #94a3b8;
    }
    .diff-select {
        max-width: 12rem;
        padding: 0.45rem 0.6rem;
        border-radius: 0.5rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #f8fafc;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.75rem;
    }
</style>
