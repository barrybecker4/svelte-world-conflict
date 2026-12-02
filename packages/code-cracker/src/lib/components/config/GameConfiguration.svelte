<script lang="ts">
    import { Button } from 'shared-ui';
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
        MIN_POSITIONS,
        PALETTE
    } from '#lib/game/constants.js';
    import {
        boardSectionSummary,
        buildCreateOptions,
        buildCreateSeats,
        clampMasterSlot,
        countOpenSeats,
        fillOpenSeatsWithAi,
        hasAiSeat,
        initialLocalSeats,
        playersExpandedSummary,
        playersSectionSummary,
        resizeLocalSeats,
        rulesSectionSummary,
        type LocalSeat,
        type SeatKind
    } from './gameConfigurationSeats.js';
    import ConfigSection from './ConfigSection.svelte';
    import NumberStepper from './NumberStepper.svelte';
    import RangeSlider from './RangeSlider.svelte';
    import SeatCard from './SeatCard.svelte';
    import ToggleSwitch from './ToggleSwitch.svelte';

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
    let masterSlotIndex = $state(0);
    let seats = $state<LocalSeat[]>(initialLocalSeats(DEFAULT_MAX_PLAYERS));
    let positions = $state(DEFAULT_POSITIONS);
    let numColors = $state(DEFAULT_COLORS);
    let scoringMode = $state<ScoringMode>('traditional');
    let consistencyCheck = $state(false);
    let maxGuesses = $state(DEFAULT_MAX_GUESSES);
    let autoScoreSeconds = $state(DEFAULT_AUTO_SCORE_SECONDS);
    let aiThinkDelaySeconds = $state(DEFAULT_AI_THINK_DELAY_SECONDS);

    let playersOpen = $state(true);
    let boardOpen = $state(false);
    let rulesOpen = $state(false);

    const enhancedScoring = $derived(scoringMode === 'easy');
    const openSeatCount = $derived(countOpenSeats(seats));
    const showAiDelay = $derived(hasAiSeat(seats));
    const playersSummary = $derived(playersSectionSummary(seatCount, seats));
    const playersExpanded = $derived(playersExpandedSummary(seatCount, seats));
    const boardSummary = $derived(boardSectionSummary(positions, numColors, maxGuesses));
    const rulesSummary = $derived(
        rulesSectionSummary({
            enhancedScoring,
            consistencyCheck,
            autoScoreSeconds,
            aiThinkDelaySeconds,
            hasAi: showAiDelay
        })
    );

    function setEnhancedScoring(checked: boolean) {
        scoringMode = checked ? 'easy' : 'traditional';
    }

    function resizeSeats(n: number) {
        seats = resizeLocalSeats(seats, n);
        masterSlotIndex = clampMasterSlot(masterSlotIndex, n);
        seatCount = n;
    }

    function setKind(i: number, kind: SeatKind) {
        if (i === 0 && kind !== 'human') return;
        seats = seats.map((s, idx) => (idx === i ? { ...s, kind } : s));
    }

    function setDiff(i: number, difficulty: AiDifficulty) {
        seats = seats.map((s, idx) => (idx === i ? { ...s, difficulty } : s));
    }

    function fillOpenWithAi() {
        seats = fillOpenSeatsWithAi(seats);
    }

    function handleSubmit() {
        if (!playerName.trim()) return;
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
    <header class="header">
        <h1>New Code Cracker</h1>
        <p class="subtitle">Set up the players and the rules.</p>
    </header>

    {#if error}
        <p class="err">{error}</p>
    {/if}

    <div class="sections">
        <ConfigSection id="players" title="Players" bind:open={playersOpen} summary={playersSummary}>
            <div class="players-toolbar">
                <NumberStepper
                    label="Players"
                    min={MIN_PLAYERS}
                    max={MAX_PLAYERS}
                    bind:value={seatCount}
                    onValueChange={resizeSeats}
                    testid="seat-count"
                />
                <p class="expanded-summary">{playersExpanded}</p>
                <div class="fill-wrap">
                    <Button
                        variant="ghost"
                        disabled={busy || openSeatCount === 0}
                        onclick={fillOpenWithAi}
                        data-testid="fill-open-ai"
                    >
                        Fill open seats with AI
                    </Button>
                </div>
            </div>

            <div class="seats">
                {#each seats as seat, i (i)}
                    <SeatCard
                        index={i}
                        {seat}
                        {masterSlotIndex}
                        isCreator={i === 0}
                        {playerName}
                        {onPlayerNameChange}
                        onSetKind={setKind}
                        onSetDiff={setDiff}
                        onMakeMaster={idx => (masterSlotIndex = idx)}
                    />
                {/each}
            </div>
        </ConfigSection>

        <ConfigSection id="board" title="Board" bind:open={boardOpen} summary={boardSummary}>
            <div class="board-grid">
                <NumberStepper
                    label="Positions"
                    min={MIN_POSITIONS}
                    max={MAX_POSITIONS}
                    bind:value={positions}
                />
                <NumberStepper
                    label="Colors"
                    min={MIN_COLORS}
                    max={MAX_COLORS}
                    bind:value={numColors}
                />
            </div>
            <RangeSlider
                label="Max guesses"
                min={MIN_MAX_GUESSES}
                max={MAX_MAX_GUESSES}
                bind:value={maxGuesses}
            />

            <div class="preview" aria-hidden="true">
                <div class="preview-row">
                    <span class="preview-label">Code</span>
                    <div class="dots">
                        {#each Array(positions) as _, i (i)}
                            <span class="dot empty"></span>
                        {/each}
                    </div>
                </div>
                <div class="preview-row">
                    <span class="preview-label">Colors</span>
                    <div class="dots">
                        {#each Array(numColors) as _, i (i)}
                            <span class="dot filled" style={`background:${PALETTE[i]}`}></span>
                        {/each}
                    </div>
                </div>
            </div>
        </ConfigSection>

        <ConfigSection id="rules" title="Rules" bind:open={rulesOpen} summary={rulesSummary}>
            <div class="rules-stack">
                <ToggleSwitch
                    label="Enhanced scoring"
                    checked={enhancedScoring}
                    onCheckedChange={setEnhancedScoring}
                    testid="enhanced-scoring"
                />
                <ToggleSwitch
                    label="Consistency check"
                    bind:checked={consistencyCheck}
                    testid="consistency-check"
                />
                <RangeSlider
                    label="Auto-score timer"
                    min={MIN_AUTO_SCORE_SECONDS}
                    max={MAX_AUTO_SCORE_SECONDS}
                    bind:value={autoScoreSeconds}
                    formatValue={n => `${n} s`}
                    testid="auto-score-seconds"
                />
                {#if showAiDelay}
                    <RangeSlider
                        label="AI think delay"
                        min={MIN_AI_THINK_DELAY_SECONDS}
                        max={MAX_AI_THINK_DELAY_SECONDS}
                        bind:value={aiThinkDelaySeconds}
                        formatValue={n => `${n} s`}
                        testid="ai-think-delay"
                    />
                {/if}
            </div>
        </ConfigSection>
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
        --cc-cfg-page: #0b1020;
        --cc-cfg-card: #121a2c;
        --cc-cfg-border: #232d48;
        --cc-cfg-accent: #2a5bd7;
        --cc-cfg-master: #5ea0ff;
        --cc-cfg-focus: #93c5fd;

        max-width: 1000px;
        margin: 0 auto;
        padding: 1.25rem 1rem 2rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        color: #e2e8f0;
    }

    .header h1 {
        margin: 0;
        font-size: 1.75rem;
        font-weight: 700;
        color: #f1f5f9;
    }

    .subtitle {
        margin: 0.35rem 0 0;
        color: #94a3b8;
        font-size: 0.95rem;
    }

    .err {
        margin: 0;
        color: #f87171;
    }

    .sections {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .players-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 0.75rem 1rem;
        margin-bottom: 0.85rem;
    }

    .expanded-summary {
        margin: 0;
        flex: 1 1 12rem;
        font-size: 0.85rem;
        color: #94a3b8;
        align-self: center;
    }

    .fill-wrap {
        margin-left: auto;
    }

    .seats {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 400px), 1fr));
        gap: 10px;
    }

    .board-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
        gap: 0.75rem 1.25rem;
        margin-bottom: 0.85rem;
    }

    .preview {
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid var(--cc-cfg-border);
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }

    .preview-row {
        display: flex;
        align-items: center;
        gap: 0.75rem;
    }

    .preview-label {
        width: 3.5rem;
        font-size: 0.8rem;
        color: #94a3b8;
    }

    .dots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }

    .dot {
        width: 1.1rem;
        height: 1.1rem;
        border-radius: 50%;
    }

    .dot.empty {
        border: 1.5px dashed #64748b;
        background: transparent;
    }

    .dot.filled {
        border: 1px solid rgb(255 255 255 / 0.15);
    }

    .rules-stack {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .actions {
        display: flex;
        gap: 0.75rem;
        justify-content: flex-end;
        padding-top: 0.25rem;
    }

    .configure :global(.btn-base:focus-visible) {
        outline: 2px solid var(--cc-cfg-focus);
        outline-offset: 2px;
    }
</style>
