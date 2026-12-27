<script lang="ts">
    import {
        AudioButton,
        Button,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        IconButton,
        TruncatedName
    } from 'shared-ui';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import { formatPhaseSeconds, PHASE_LABELS } from '#lib/game/phaseLabels.js';
    import {
        DEFAULT_GAME_DURATION,
        formatRatingFilter,
        gameDurationLabel,
        isGameDuration,
        resolveRatingFilter
    } from '#lib/game/constants.js';
    import { VERSION } from '#lib/version.js';
    import type { GameRecord } from '#lib/game/types.js';

    const GAME_TITLE = 'Ethics Check';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        isConnected?: boolean;
        isGameOver?: boolean;
        onShowInstructions?: () => void;
        onShowSummary?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
    }

    let {
        game,
        mySlotIndex,
        isConnected = false,
        isGameOver = false,
        onShowInstructions,
        onShowSummary,
        onResign,
        onLeave
    }: Props = $props();

    let showFeedbackDialog = $state(false);
    let now = $state(Date.now());
    let lastTickSecond = $state<number | null>(null);

    $effect(() => {
        const id = setInterval(() => {
            now = Date.now();
        }, 250);
        return () => clearInterval(id);
    });

    $effect(() => {
        audioSystem.initializeAudio?.();
    });

    const cs = $derived(game.ethicsState);
    const namedPlayers = $derived(game.players.filter(p => p.name.trim()));
    const localPlayer = $derived(
        mySlotIndex !== null ? game.players.find(p => p.slotIndex === mySlotIndex) : undefined
    );
    const timerActive = $derived(!isGameOver && cs.phaseEndsAt > 0);
    const secondsLeft = $derived(timerActive ? Math.max(0, Math.ceil((cs.phaseEndsAt - now) / 1000)) : 0);
    const countdownTicks = $derived(timerActive && cs.phase !== 'JUDGE' && secondsLeft > 0 && secondsLeft <= 10);
    const askingName = $derived(game.players.find(p => p.slotIndex === cs.askingSlot)?.name ?? `P${cs.askingSlot}`);
    const answeringSlot = $derived(cs.active?.answeringSlot ?? null);
    const lastTurn = $derived(cs.turnLog.length > 0 ? cs.turnLog[cs.turnLog.length - 1] : null);
    const challenges = $derived(cs.turnLog.filter(entry => entry.challenge).length);
    const matches = $derived(cs.turnLog.filter(entry => entry.matched).length);
    const deckLabel = $derived(
        `${formatRatingFilter(resolveRatingFilter(cs))} · ${cs.tagFilter.length > 0 ? `${cs.tagFilter.length} tags` : 'all tags'}`
    );
    const durationLabel = $derived(
        gameDurationLabel(isGameDuration(cs.gameDuration) ? cs.gameDuration : DEFAULT_GAME_DURATION)
    );
    const timerLabel = $derived(
        cs.timersEnabled === false ? 'Off' : `${Math.round((cs.timeLimitMs ?? 60_000) / 60_000)} min`
    );

    $effect(() => {
        if (!countdownTicks) {
            lastTickSecond = null;
            return;
        }
        if (lastTickSecond === secondsLeft) return;
        lastTickSecond = secondsLeft;
        playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
    });

    function handCount(slot: number): number {
        const h = cs.hands[String(slot)];
        if (Array.isArray(h)) return h.length;
        if (h && typeof h === 'object' && 'count' in h) return (h as { count: number }).count;
        return 0;
    }

    function roleLabel(slot: number): string | null {
        if (cs.phase === 'GAME_OVER' && cs.winnerSlot === slot) return 'Winner';
        if (slot === cs.askingSlot && cs.phase !== 'GAME_OVER') return 'Asking';
        if (answeringSlot === slot && cs.phase !== 'GAME_OVER') return 'Answering';
        if (cs.active?.challengerSlot === slot && cs.phase !== 'GAME_OVER') return 'Challenging';
        return null;
    }
</script>

<div class="panel" data-testid="game-info-panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : GAME_TITLE}</h1>

    {#if game.roomCode}
        <p class="room-code">
            Room <code data-testid="room-code">{game.roomCode}</code>
        </p>
    {/if}

    {#if !isGameOver && timerActive}
        <div class="stats">
            <div class="stat-row" class:urgent={secondsLeft <= 10}>
                <span>Time left</span>
                <strong data-testid="game-timer">{formatPhaseSeconds(secondsLeft)}</strong>
            </div>
            <div class="stat-row">
                <span>Asking</span>
                <strong data-testid="asking-player">{askingName}</strong>
            </div>
        </div>
    {/if}

    <div class="players" data-testid="player-list">
        <span class="section-label">Players</span>
        <ul>
            {#each namedPlayers as player (player.slotIndex)}
                {@const role = roleLabel(player.slotIndex)}
                {@const count = handCount(player.slotIndex)}
                {@const lastCard = count === 1 && cs.oneCardAnnounced.includes(player.slotIndex)}
                <li
                    class="player-row"
                    class:you={player.slotIndex === mySlotIndex}
                    class:asking={player.slotIndex === cs.askingSlot && !isGameOver}
                    class:winner={isGameOver && cs.winnerSlot === player.slotIndex}
                    data-testid="sidebar-player-{player.slotIndex}"
                >
                    <span class="player-name">
                        <span class="player-dot" style:background={player.color} aria-hidden="true"></span>
                        <TruncatedName name={player.name} />
                        {#if player.slotIndex === mySlotIndex}
                            <span class="you-label">(you)</span>
                        {/if}
                        <span class="hand-count" data-testid="hand-count-{player.slotIndex}"
                            >{count} {count === 1 ? 'card' : 'cards'}</span
                        >
                    </span>
                    {#if role || lastCard}
                        <span class="player-meta">
                            {#if lastCard}
                                <span class="badge">1 left</span>
                            {/if}
                            {#if role}
                                <span class="role">{role}</span>
                            {/if}
                        </span>
                    {/if}
                </li>
            {/each}
            {#if cs.judgeMode}
                <li class="player-row judge-row" data-testid="sidebar-judge">
                    <span class="player-name">
                        <span class="player-dot judge-dot" aria-hidden="true"></span>
                        Judge
                    </span>
                    <span class="player-meta">
                        <span class="role">AI · Challenges only</span>
                        {#if cs.judgeVerdict}
                            <span class="role" data-testid="judge-sidebar-verdict"
                                >{cs.judgeVerdict === 'SINCERE' ? 'Sincere' : 'Bluff'}</span
                            >
                        {/if}
                    </span>
                </li>
            {/if}
        </ul>
    </div>

    <details class="stats" data-testid="game-stats">
        <summary>Game details</summary>
        <div class="stat-row">
            <span>Phase</span>
            <strong data-testid="game-phase">{PHASE_LABELS[cs.phase]}</strong>
        </div>
        <div class="stat-row">
            <span>Turn</span>
            <strong data-testid="turn-number">{cs.turnIndex + 1}</strong>
        </div>
        <div class="stat-row">
            <span>Turns played</span>
            <strong data-testid="turns-played">{cs.turnLog.length}</strong>
        </div>
        <div class="stat-row">
            <span>Matches</span>
            <strong data-testid="match-count">{matches}</strong>
        </div>
        <div class="stat-row">
            <span>Challenges</span>
            <strong data-testid="challenge-count">{challenges}</strong>
        </div>
        <div class="stat-row">
            <span>Deck</span>
            <strong data-testid="deck-settings">{deckLabel}</strong>
        </div>
        <div class="stat-row">
            <span>Duration</span>
            <strong data-testid="duration-settings">{durationLabel}</strong>
        </div>
        <div class="stat-row">
            <span>Timer</span>
            <strong data-testid="timer-settings">{timerLabel}</strong>
        </div>
        {#if lastTurn}
            <p class="last-turn" data-testid="last-turn">
                Last: {lastTurn.matched ? 'match' : 'miss'}
                {#if lastTurn.challenge}
                    · {lastTurn.challenge.outcome.toLowerCase().replaceAll('_', ' ')}
                {/if}
            </p>
        {/if}
    </details>

    {#if isGameOver}
        <div class="action-section">
            {#if onShowSummary}
                <Button
                    variant="secondary"
                    size="md"
                    onclick={onShowSummary}
                    customClass="summary-btn"
                    data-testid="panel-view-summary"
                >
                    View summary
                </Button>
            {/if}
            {#if onLeave}
                <Button variant="primary" size="md" onclick={onLeave} customClass="leave-btn" data-testid="leave-btn">
                    Home
                </Button>
            {/if}
        </div>
    {/if}

    <div class="icon-buttons" data-testid="nav-actions">
        <AudioButton {audioSystem} testSound={SOUNDS.GAME_WON} />
        {#if onShowInstructions}
            <IconButton
                title="Instructions"
                aria-label="Instructions"
                onclick={onShowInstructions}
                data-testid="instructions-btn">❓</IconButton
            >
        {/if}
        {#if onResign && !isGameOver}
            <IconButton title="Resign" aria-label="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status-bottom" data-testid="connection-status">
        <ConnectionStatus {isConnected} finished={isGameOver} size="sm" />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName={GAME_TITLE}
    gameVersion={VERSION}
    playerName={localPlayer?.name}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .panel {
        padding: 1rem;
        padding-top: calc(1rem + env(safe-area-inset-top, 0px));
        padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
        padding-left: calc(1rem + env(safe-area-inset-left, 0px));
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        min-height: 100%;
        box-sizing: border-box;
        gap: 0.85rem;
    }

    .game-title {
        margin: 0;
        font-size: 1.55rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-soft, #fbbf24), var(--game-accent, #f59e0b));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .room-code {
        margin: 0;
        font-size: 0.8rem;
        color: #9ca3af;
    }

    .room-code code {
        font-size: 0.85rem;
        letter-spacing: 0.08em;
        color: #d4d4d8;
    }

    .section-label {
        display: block;
        font-size: 0.75rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 0.45rem;
    }

    .stats,
    .players {
        display: flex;
        flex-direction: column;
    }

    summary {
        min-height: 44px;
        line-height: 44px;
        font-size: 0.9rem;
        color: #cbd5e1;
        cursor: pointer;
        touch-action: manipulation;
    }

    .stat-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.28rem 0;
        font-size: 0.85rem;
        color: #a1a1aa;
        border-bottom: 1px solid #27272a;
    }

    .stat-row strong {
        color: #f4f4f5;
        font-variant-numeric: tabular-nums;
        text-align: right;
    }

    .stat-row.urgent strong {
        color: #f87171;
    }

    .last-turn {
        margin: 0.45rem 0 0;
        font-size: 0.78rem;
        color: #a1a1aa;
    }

    .players ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .player-row {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        padding: 0.4rem 0.45rem;
        border-radius: 0.4rem;
        border: 1px solid transparent;
        background: #18181b;
    }

    .player-row.you {
        border-color: color-mix(in srgb, var(--game-accent, #f59e0b) 55%, #3f3f46);
    }

    .player-row.asking {
        box-shadow: inset 3px 0 0 #a855f7;
    }

    .player-row.winner {
        box-shadow: inset 3px 0 0 #34d399;
        background: rgb(52 211 153 / 0.1);
    }

    .player-name {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        min-width: 0;
        font-size: 0.88rem;
        font-weight: 600;
    }

    .player-dot {
        width: 0.7rem;
        height: 0.7rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .you-label {
        color: #9ca3af;
        font-weight: 500;
        flex-shrink: 0;
    }

    .player-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        align-items: center;
        padding-left: 1.15rem;
        font-size: 0.72rem;
        color: #a1a1aa;
    }

    .hand-count {
        flex-shrink: 0;
        margin-left: auto;
        font-size: 0.8rem;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        color: #a1a1aa;
    }

    .badge {
        background: #f59e0b;
        color: #18181b;
        border-radius: 4px;
        padding: 0 0.25rem;
        font-size: 0.68rem;
        font-weight: 700;
    }

    .role {
        color: #c4b5fd;
        font-weight: 600;
    }

    .judge-row {
        opacity: 0.92;
    }

    .judge-dot {
        background: #a855f7;
    }

    .action-section {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding-top: 0.35rem;
    }

    :global(.summary-btn),
    :global(.leave-btn) {
        width: 100%;
    }

    .icon-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: auto;
    }

    .connection-status-bottom {
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
    }
</style>
