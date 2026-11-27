<script lang="ts">
    import { Button, EditablePlayerName } from 'shared-ui';
    import type { CreateGameSeat } from '#lib/client/GameApiClient.js';
    import type { AiDifficulty, GameOptions, ScoringMode } from '#lib/game/types.js';
    import {
        DEFAULT_AI_THINK_DELAY_SECONDS,
        DEFAULT_AUTO_SCORE_SECONDS,
        DEFAULT_COLORS,
        DEFAULT_MAX_GUESSES,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_POSITIONS,
        MAX_AI_THINK_DELAY_SECONDS,
        MAX_AUTO_SCORE_SECONDS,
        MAX_COLORS,
        MAX_MAX_GUESSES,
        MAX_PLAYERS,
        MAX_POSITIONS,
        MIN_AI_THINK_DELAY_SECONDS,
        MIN_AUTO_SCORE_SECONDS,
        MIN_COLORS,
        MIN_MAX_GUESSES,
        MIN_PLAYERS,
        MIN_POSITIONS
    } from '#lib/game/constants.js';
    import {
        buildCreateOptions,
        buildCreateSeats,
        clampMasterSlot,
        clampSeatCount,
        typedSeatCount,
        initialLocalSeats,
        resizeLocalSeats,
        type LocalSeat,
        type SeatKind
    } from './gameConfigurationSeats.js';
    import { seatRoleLabel } from '#lib/game/playerSlots.js';
    import ClampedNumberField from './ClampedNumberField.svelte';

    interface Props {
        playerName: string;
        onPlayerNameChange: (name: string) => void;
        busy?: boolean;
        error?: string | null;
        onBack: () => void;
        onCreate: (seats: CreateGameSeat[], masterSlotIndex: number, options: GameOptions) => void | Promise<void>;
    }

    let { playerName, onPlayerNameChange, busy = false, error = null, onBack, onCreate }: Props = $props();

    let seatCount = $state(DEFAULT_MAX_PLAYERS);
    let seatCountInput = $state<HTMLInputElement | null>(null);
    let masterSlotIndex = $state(0);
    let seats = $state<LocalSeat[]>(initialLocalSeats(DEFAULT_MAX_PLAYERS));
    let positions = $state(DEFAULT_POSITIONS);
    let numColors = $state(DEFAULT_COLORS);
    let scoringMode = $state<ScoringMode>('traditional');
    let consistencyCheck = $state(false);
    let maxGuesses = $state(DEFAULT_MAX_GUESSES);
    let autoScoreSeconds = $state(DEFAULT_AUTO_SCORE_SECONDS);
    let aiThinkDelaySeconds = $state(DEFAULT_AI_THINK_DELAY_SECONDS);

    const enhancedScoring = $derived(scoringMode === 'easy');

    function setEnhancedScoring(checked: boolean) {
        scoringMode = checked ? 'easy' : 'traditional';
    }

    function resizeSeats(n: number) {
        seats = resizeLocalSeats(seats, n);
        masterSlotIndex = clampMasterSlot(masterSlotIndex, n);
        seatCount = n;
    }

    /** Clamp and apply whatever is in the field, so Create never uses a stale count. */
    function commitSeatCount() {
        if (!seatCountInput) return;
        const n = clampSeatCount(seatCountInput.value);
        resizeSeats(n);
        seatCountInput.value = String(n);
    }

    function setKind(i: number, kind: SeatKind) {
        if (i === 0 && kind !== 'human') return; // creator stays human for create flow
        seats = seats.map((s, idx) => (idx === i ? { ...s, kind } : s));
    }

    function setDiff(i: number, difficulty: AiDifficulty) {
        seats = seats.map((s, idx) => (idx === i ? { ...s, difficulty } : s));
    }

    function handleSubmit() {
        if (!playerName.trim()) return;
        commitSeatCount();
        onCreate(
            buildCreateSeats(seats, playerName),
            masterSlotIndex,
            buildCreateOptions({
                positions,
                numColors,
                scoringMode,
                consistencyCheck,
                maxGuesses,
                autoScoreSeconds,
                aiThinkDelaySeconds
            })
        );
    }
</script>

<div class="configure" data-testid="game-configuration">
    <header>
        <h1>New Code Cracker</h1>
        <p>Configure Master, guessers, and rules.</p>
    </header>

    {#if error}
        <p class="err">{error}</p>
    {/if}

    <label>
        Players, including the Master ({MIN_PLAYERS}–{MAX_PLAYERS})
        <input
            type="number"
            min={MIN_PLAYERS}
            max={MAX_PLAYERS}
            value={seatCount}
            bind:this={seatCountInput}
            oninput={e => {
                const n = typedSeatCount((e.currentTarget as HTMLInputElement).value);
                if (n !== null) resizeSeats(n);
            }}
            onchange={commitSeatCount}
            data-testid="seat-count"
        />
        <span class="seat-summary" data-testid="seat-summary"
            >1 Master + {seatCount - 1} {seatCount - 1 === 1 ? 'Guesser' : 'Guessers'}</span
        >
    </label>

    <p class="seats-help" id="master-help">
        Choose which seat is the <strong>Master</strong> (sets the secret code). Every other seat is a Guesser.
    </p>
    <div class="seats" role="radiogroup" aria-describedby="master-help" aria-label="Seats">
        {#each seats as seat, i (i)}
            {@const label = seatRoleLabel(i, masterSlotIndex)}
            <div class="seat" class:master={masterSlotIndex === i} data-testid={`seat-card-${i}`}>
                <div class="seat-title">{label}{i === 0 ? ' (you)' : ''}</div>
                <label class="master-pick" title="The Master sets the secret code; all other seats guess it">
                    <input
                        type="radio"
                        name="master"
                        checked={masterSlotIndex === i}
                        onchange={() => (masterSlotIndex = i)}
                        data-testid={`master-radio-${i}`}
                    />
                    {masterSlotIndex === i ? 'Master' : 'Make Master'}
                </label>
                {#if i === 0}
                    <div class="you" data-testid="creator-name">
                        <EditablePlayerName {playerName} onNameChange={onPlayerNameChange} placeholder="Your name" />
                    </div>
                    <span class="name-hint">Click your name to change it</span>
                {:else}
                    <select
                        value={seat.kind}
                        aria-label={`${label}: who plays this seat`}
                        onchange={e => setKind(i, (e.currentTarget as HTMLSelectElement).value as SeatKind)}
                        data-testid={`seat-kind-${i}`}
                    >
                        <option value="open">Open (a person joins)</option>
                        <option value="ai">AI</option>
                    </select>
                    {#if seat.kind === 'ai'}
                        <select
                            value={seat.difficulty}
                            aria-label={`${label}: AI difficulty`}
                            onchange={e => setDiff(i, (e.currentTarget as HTMLSelectElement).value as AiDifficulty)}
                        >
                            <option value="easy">Easy</option>
                            <option value="medium">Medium</option>
                            <option value="hard">Hard</option>
                        </select>
                    {/if}
                {/if}
            </div>
        {/each}
    </div>

    <div class="opts">
        <ClampedNumberField label="Positions" min={MIN_POSITIONS} max={MAX_POSITIONS} bind:value={positions} />
        <ClampedNumberField label="Colors" min={MIN_COLORS} max={MAX_COLORS} bind:value={numColors} />
        <ClampedNumberField
            label="Max guesses"
            min={MIN_MAX_GUESSES}
            max={MAX_MAX_GUESSES}
            bind:value={maxGuesses}
        />
        <label
            class="check-opt"
            title="Borders each peg black or white when possible — more information than black/white counts alone"
        >
            <input
                type="checkbox"
                checked={enhancedScoring}
                onchange={e => setEnhancedScoring((e.currentTarget as HTMLInputElement).checked)}
                data-testid="enhanced-scoring"
            />
            Enhanced scoring
        </label>
        <label
            class="check-opt"
            title="Guessers can check whether a draft could be the Secret before submitting"
        >
            <input type="checkbox" bind:checked={consistencyCheck} data-testid="consistency-check" />
            Consistency check
        </label>
        <ClampedNumberField
            label="Auto-score timer (s)"
            min={MIN_AUTO_SCORE_SECONDS}
            max={MAX_AUTO_SCORE_SECONDS}
            bind:value={autoScoreSeconds}
            testid="auto-score-seconds"
        />
        <ClampedNumberField
            label="AI think delay (s)"
            min={MIN_AI_THINK_DELAY_SECONDS}
            max={MAX_AI_THINK_DELAY_SECONDS}
            bind:value={aiThinkDelaySeconds}
            testid="ai-think-delay"
        />
    </div>

    <div class="actions">
        <Button variant="ghost" onclick={onBack} disabled={busy}>Back</Button>
        <Button
            variant="primary"
            onclick={handleSubmit}
            disabled={busy || !playerName.trim()}
            data-testid="create-game"
        >
            Create
        </Button>
    </div>
</div>

<style>
    .configure {
        max-width: 52rem;
        margin: 0 auto;
        padding: 1.5rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .err {
        color: #f87171;
    }
    .seats-help {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
    .seats {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
        gap: 0.75rem;
    }
    .seat {
        border: 1px solid rgb(148 163 184 / 0.3);
        border-radius: 0.5rem;
        padding: 0.65rem;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        background: rgb(15 23 42 / 0.5);
    }
    .seat.master {
        border-color: var(--game-accent-500, #38bdf8);
    }
    .opts {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
        gap: 0.75rem;
    }
    label {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    .seat-summary {
        font-size: 0.75rem;
        color: #94a3b8;
    }
    input,
    select {
        background: rgb(15 23 42);
        border: 1px solid rgb(148 163 184 / 0.35);
        border-radius: 0.35rem;
        padding: 0.35rem 0.5rem;
        color: inherit;
    }
    .actions {
        display: flex;
        gap: 0.75rem;
        justify-content: flex-end;
    }
    .seat-title {
        font-weight: 600;
    }
    .name-hint {
        font-size: 0.7rem;
        color: #94a3b8;
    }
    .master-pick {
        flex-direction: row;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.75rem;
    }
    .check-opt {
        flex-direction: row;
        align-items: center;
        gap: 0.45rem;
        padding-top: 1.4rem;
    }
    .check-opt input {
        width: 1rem;
        height: 1rem;
        accent-color: var(--game-accent-500, #38bdf8);
    }
</style>
