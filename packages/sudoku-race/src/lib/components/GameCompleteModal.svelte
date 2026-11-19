<script lang="ts">
    import { Button, Modal, RematchActions, TruncatedName } from 'shared-ui';
    import type { GameRecord, Player } from '#lib/game/types.js';
    import SudokuGrid from './SudokuGrid.svelte';
    import { formatElapsedMs } from '#lib/formatElapsed.js';
    import { collaborativeContributions } from '#lib/game/completion.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { playSoundSafe } from '#lib/client/audio/playSoundSafe.js';

    interface Props {
        isOpen: boolean;
        game: GameRecord;
        mySlotIndex: number | null;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onClose: () => void;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        isOpen,
        game,
        mySlotIndex,
        rematchBusy = false,
        rematchError = null,
        onClose,
        onRematch,
        onJoinRematch
    }: Props = $props();

    const hasRematch = $derived(!!game.rematchGameId);

    const s = $derived(game.sudoku);
    const isCompetitive = $derived(s.settings.playMode === 'competitive');
    const occupiedFailed = $derived(
        game.players
            .filter(p => p.name)
            .every(p => s.failedAtBySlot?.[String(p.slotIndex)] != null)
    );
    const isMistakeFailure = $derived(
        occupiedFailed &&
            s.winnerSlotIndex == null &&
            s.finishedAt == null
    );
    const isSuccessMode = $derived(
        !isMistakeFailure && (!isCompetitive || game.maxPlayers === 1)
    );
    const namedPlayers = $derived(game.players.filter(p => p.name));
    const activePlayers = $derived(game.players.filter(p => p.name && s.boardsBySlot?.[String(p.slotIndex)]));
    const showContributions = $derived(
        !isCompetitive &&
            !isMistakeFailure &&
            namedPlayers.length >= 2 &&
            s.enteredBySlot &&
            s.sharedBoard &&
            s.solution
    );
    const contributions = $derived(
        showContributions
            ? collaborativeContributions(s.sharedBoard!, s.givens, s.solution!, s.enteredBySlot!)
            : []
    );
    const winner = $derived(
        s.winnerSlotIndex != null ? game.players.find(p => p.slotIndex === s.winnerSlotIndex) : undefined
    );
    const iWon = $derived(isCompetitive && !isSuccessMode && !isMistakeFailure && mySlotIndex !== null && s.winnerSlotIndex === mySlotIndex);

    let selectedTab = $state<number | null>(null);
    let fanfarePlayed = $state(false);

    const selectedPlayer = $derived(
        selectedTab !== null ? activePlayers.find(p => p.slotIndex === selectedTab) : undefined
    );
    const selectedBoard = $derived(selectedTab !== null ? s.boardsBySlot?.[String(selectedTab)] : undefined);
    const winnerElapsedMs = $derived(
        s.winnerSlotIndex != null && s.finishedAtBySlot
            ? (s.finishedAtBySlot[String(s.winnerSlotIndex)] ?? 0) - s.startedAt
            : 0
    );
    const successElapsedMs = $derived.by(() => {
        if (s.finishedAt) return s.finishedAt - s.startedAt;
        const key = mySlotIndex !== null ? String(mySlotIndex) : Object.keys(s.finishedAtBySlot ?? {})[0];
        if (key && s.finishedAtBySlot?.[key]) {
            return s.finishedAtBySlot[key]! - s.startedAt;
        }
        return 0;
    });

    function playerFinishTime(player: Player): string | null {
        const finishedAt = s.finishedAtBySlot?.[String(player.slotIndex)];
        if (!finishedAt) return null;
        return formatElapsedMs(finishedAt - s.startedAt);
    }

    function selectTab(slotIndex: number) {
        selectedTab = slotIndex;
    }

    $effect(() => {
        if (!isOpen) {
            fanfarePlayed = false;
            return;
        }

        if (s.winnerSlotIndex != null && selectedTab === null) {
            selectedTab = s.winnerSlotIndex;
        } else if (selectedTab === null && activePlayers.length > 0) {
            selectedTab = activePlayers[0]!.slotIndex;
        }

        if (!fanfarePlayed) {
            fanfarePlayed = true;
            if (isMistakeFailure) {
                playSoundSafe(audioSystem, SOUNDS.GAME_LOST);
            } else if (isSuccessMode) {
                playSoundSafe(audioSystem, SOUNDS.PUZZLE_COMPLETE);
            } else if (iWon) {
                playSoundSafe(audioSystem, SOUNDS.GAME_WON);
            } else {
                playSoundSafe(audioSystem, SOUNDS.GAME_LOST);
            }
        }
    });
</script>

<Modal
    {isOpen}
    title={isMistakeFailure ? 'Out of guesses' : isSuccessMode ? 'Success!' : 'Game complete'}
    width="min(100%, 28rem)"
    height="auto"
    showCloseButton={true}
    onclose={onClose}
>
    <div class="complete-modal" data-testid="game-complete-modal">
        {#if isMistakeFailure}
            <div class="hero fail-hero">
                <div class="hero-icon fail-icon" aria-hidden="true">✕</div>
                <p class="hero-text" data-testid="mistake-failure-message">Out of incorrect guesses</p>
                <p class="time-line muted">The solved puzzle is shown behind this dialog.</p>
            </div>
        {:else if isSuccessMode}
            <div class="hero success-hero">
                <div class="hero-icon" aria-hidden="true">✓</div>
                <p class="hero-text">Puzzle solved!</p>
                <p class="time-line" data-testid="success-elapsed">
                    Completed in <strong>{formatElapsedMs(successElapsedMs)}</strong>
                </p>
            </div>

            {#if showContributions && contributions.length > 0}
                <div class="contributions-section" data-testid="collaborative-contributions">
                    <span class="section-label">Contributions</span>
                    <ul class="contributions-list">
                        {#each contributions as contribution (contribution.slotIndex)}
                            {@const player = namedPlayers.find(p => p.slotIndex === contribution.slotIndex)}
                            {#if player}
                                <li
                                    class="contribution-row"
                                    data-testid="contribution-{contribution.slotIndex}"
                                >
                                    <span class="contribution-name">
                                        <span class="player-dot" style="background: {player.color}" aria-hidden="true"></span>
                                        <TruncatedName name={player.name} />
                                        {#if mySlotIndex === player.slotIndex}
                                            <span class="you-label">(you)</span>
                                        {/if}
                                    </span>
                                    <span class="contribution-value">{contribution.percent}%</span>
                                    <div class="contribution-bar" aria-hidden="true">
                                        <div
                                            class="contribution-bar-fill"
                                            style="width: {contribution.percent}%; background: {player.color}"
                                        ></div>
                                    </div>
                                </li>
                            {/if}
                        {/each}
                    </ul>
                </div>
            {/if}
        {:else}
            <div class="hero competitive-hero">
                <div class="hero-icon trophy" aria-hidden="true">🏆</div>
                <p class="winner-line" data-testid="winner-name">
                    Winner: <strong>{winner?.name ?? 'Unknown'}</strong>
                </p>
                <p class="time-line" data-testid="winner-elapsed">
                    Solved in <strong>{formatElapsedMs(winnerElapsedMs)}</strong>
                </p>
                {#if iWon}
                    <p class="personal-note">You won the race!</p>
                {:else if mySlotIndex !== null && winner}
                    <p class="personal-note muted">
                        {winner.name} finished first.
                    </p>
                {/if}
            </div>

            {#if activePlayers.length > 0}
                <div class="player-tabs" role="tablist" aria-label="Player boards">
                    {#each activePlayers as player (player.slotIndex)}
                        {@const isWinner = player.slotIndex === s.winnerSlotIndex}
                        {@const finishTime = playerFinishTime(player)}
                        <button
                            type="button"
                            role="tab"
                            class="tab"
                            class:tab--active={selectedTab === player.slotIndex}
                            aria-selected={selectedTab === player.slotIndex}
                            onclick={() => selectTab(player.slotIndex)}
                        >
                            <span class="tab-dot" style="background: {player.color}"></span>
                            <span class="tab-name">{player.name}</span>
                            {#if isWinner}
                                <span class="tab-badge">Winner</span>
                            {/if}
                            {#if finishTime}
                                <span class="tab-time">{finishTime}</span>
                            {/if}
                        </button>
                    {/each}
                </div>

                {#if selectedBoard && selectedPlayer}
                    <div class="board-panel" role="tabpanel">
                        <p class="board-caption">
                            {selectedPlayer.name}'s board at finish
                            {#if selectedPlayer.slotIndex !== s.winnerSlotIndex}
                                <span class="board-caption-note">(incomplete)</span>
                            {/if}
                        </p>
                        <div class="board-wrap">
                            <SudokuGrid
                                board={selectedBoard}
                                givens={s.givens}
                                gridSize={s.settings.gridSize}
                                editable={false}
                            />
                        </div>
                    </div>
                {/if}
            {/if}
        {/if}
    </div>

    {#snippet footer()}
        <div class="complete-footer">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                {onJoinRematch}
            />
            <Button variant="primary" onclick={onClose} data-testid="dismiss-complete-modal">Continue</Button>
        </div>
    {/snippet}
</Modal>

<style>
    .complete-footer {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        justify-content: center;
        align-items: center;
    }

    .complete-modal {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .hero {
        text-align: center;
        padding: 0.25rem 0 0.5rem;
    }

    .hero-icon {
        width: 3rem;
        height: 3rem;
        margin: 0 auto 0.75rem;
        border-radius: 999px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.5rem;
        font-weight: 700;
    }

    .success-hero .hero-icon {
        background: rgb(52 211 153 / 0.15);
        color: var(--game-accent-primary, #34d399);
        border: 2px solid rgb(52 211 153 / 0.4);
    }

    .fail-hero .hero-icon {
        background: rgb(248 113 113 / 0.15);
        color: #f87171;
        border: 2px solid rgb(248 113 113 / 0.4);
    }

    .time-line.muted {
        color: #71717a;
    }

    .trophy {
        font-size: 2rem;
        width: auto;
        height: auto;
        background: none;
        border: none;
    }

    .hero-text {
        margin: 0 0 0.35rem;
        font-size: 1.125rem;
        font-weight: 600;
        color: var(--color-text, #e4e4e7);
    }

    .winner-line {
        margin: 0 0 0.35rem;
        font-size: 1.125rem;
        color: var(--color-text-muted, #a1a1aa);
    }

    .winner-line strong,
    .time-line strong {
        color: var(--game-accent-primary, #34d399);
    }

    .time-line {
        margin: 0;
        font-size: 1rem;
        color: var(--color-text-muted, #a1a1aa);
    }

    .personal-note {
        margin: 0.5rem 0 0;
        font-size: 0.875rem;
        color: var(--game-accent-primary, #34d399);
    }

    .personal-note.muted {
        color: var(--color-text-muted, #a1a1aa);
    }

    .player-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }

    .tab {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.35rem;
        padding: 0.45rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #18181b;
        color: #e4e4e7;
        font-size: 0.8125rem;
        cursor: pointer;
        transition:
            border-color 0.15s,
            background 0.15s;
    }

    .tab:hover {
        border-color: #52525b;
    }

    .tab--active {
        border-color: var(--game-accent-primary, #34d399);
        background: rgb(52 211 153 / 0.08);
    }

    .tab-dot {
        width: 0.625rem;
        height: 0.625rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .tab-name {
        font-weight: 600;
    }

    .tab-badge {
        font-size: 0.6875rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--game-accent-primary, #34d399);
    }

    .tab-time {
        font-variant-numeric: tabular-nums;
        color: #a1a1aa;
        width: 100%;
        text-align: left;
        padding-left: 0.85rem;
    }

    .board-panel {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .board-caption {
        margin: 0;
        font-size: 0.8125rem;
        color: #a1a1aa;
    }

    .board-caption-note {
        color: #71717a;
    }

    .board-wrap {
        width: 100%;
        max-width: 16rem;
        margin-inline: auto;
    }

    .contributions-section {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .section-label {
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #a1a1aa;
    }

    .contributions-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .contribution-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 0.25rem 0.75rem;
        align-items: center;
    }

    .contribution-name {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        font-size: 0.875rem;
        color: #e4e4e7;
        min-width: 0;
    }

    .player-dot {
        width: 0.75rem;
        height: 0.75rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .you-label {
        font-size: 0.75rem;
        color: #a1a1aa;
        flex-shrink: 0;
    }

    .contribution-value {
        font-size: 0.875rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-primary, #34d399);
        flex-shrink: 0;
    }

    .contribution-bar {
        grid-column: 1 / -1;
        height: 0.25rem;
        border-radius: 999px;
        background: #27272a;
        overflow: hidden;
    }

    .contribution-bar-fill {
        height: 100%;
        border-radius: 999px;
        min-width: 0;
        transition: width 0.3s ease;
    }
</style>
