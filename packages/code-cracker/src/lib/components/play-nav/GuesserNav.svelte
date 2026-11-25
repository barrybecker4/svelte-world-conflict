<script lang="ts">
    import type { ColorIndex, GameRecord } from '#lib/game/types.js';
    import { winnerSeatIndex } from '#lib/client/winnerPresentation.js';
    import { guesserNavSummary } from '#lib/game/redact.js';
    import { AudioButton, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import PegRow from '../guess-board/PegRow.svelte';

    interface Props {
        game: GameRecord;
        headline: string;
        playerCount: number;
        maxPlayers: number;
        isConnected?: boolean;
        isConnecting?: boolean;
        showSecretStatus?: boolean;
        secretLocked?: boolean;
        secret?: ColorIndex[];
        focusedSlot?: number | null;
        onFocus?: (slot: number) => void;
        clickable?: boolean;
        playerName?: string;
        onShowInstructions?: () => void;
        resign?: { show: boolean; title: string; reason: string | null };
        onResign?: () => void;
    }

    let {
        game,
        headline,
        playerCount,
        maxPlayers,
        isConnected = false,
        isConnecting = false,
        showSecretStatus = false,
        secretLocked = false,
        secret = [],
        focusedSlot = null,
        onFocus,
        clickable = false,
        playerName = '',
        onShowInstructions,
        resign = { show: false, title: '', reason: null },
        onResign
    }: Props = $props();

    const revealSecret = $derived(secret.length > 0 && game.status === 'COMPLETED');

    let showFeedbackDialog = $state(false);

    const rows = $derived(guesserNavSummary(game));
    const winnerSlot = $derived(
        winnerSeatIndex({
            status: game.status,
            winnerSlotIndex: game.codeCracker.winnerSlotIndex,
            noWinner: game.codeCracker.noWinner
        })
    );
</script>

<nav class="nav" aria-label="Guessers" data-testid="guesser-nav">
    <header class="header">
        <h1 class="headline" data-testid="play-headline">{headline}</h1>
        <p class="player-status" data-testid="player-count">{playerCount}/{maxPlayers} players</p>
    </header>

    {#if showSecretStatus}
        <div class="secret-status" data-testid="nav-secret-status">
            <span class="secret-label">Secret</span>
            {#if revealSecret}
                <div class="secret-pegs" data-testid="nav-secret-pegs">
                    <PegRow pegs={secret} size="sm" />
                </div>
            {:else if secretLocked}
                <span class="locked" data-testid="secret-locked">Locked</span>
            {:else}
                <span class="unlocked" data-testid="secret-unlocked">Not locked</span>
            {/if}
        </div>
    {/if}

    <h2 class="section-title">Guessers</h2>
    <ul>
        {#each rows as row (row.slotIndex)}
            {@const isWinner = winnerSlot === row.slotIndex}
            <li>
                <button
                    type="button"
                    class="row"
                    class:focused={focusedSlot === row.slotIndex}
                    class:winner={isWinner}
                    class:waiting={row.status === 'waiting_score'}
                    class:eliminated={row.status === 'eliminated'}
                    class:solved={row.status === 'solved'}
                    disabled={!clickable}
                    onclick={() => onFocus?.(row.slotIndex)}
                    data-testid={`nav-guesser-${row.slotIndex}`}
                    data-winner={isWinner ? 'true' : undefined}
                >
                    <span class="name">{row.name || `Seat ${row.slotIndex}`}</span>
                    <span class="meta">
                        <span class="count" data-testid={`nav-guess-count-${row.slotIndex}`}
                            >{row.guessCount} {row.guessCount === 1 ? 'guess' : 'guesses'}</span
                        >
                        {#if row.lastBlack !== null && row.lastWhite !== null}
                            <span
                                class="last"
                                title={`Last score: ${row.lastBlack} right color and spot, ${row.lastWhite} right color wrong spot`}
                                >{row.lastBlack}● {row.lastWhite}○</span
                            >
                        {/if}
                        {#if row.status === 'waiting_score'}
                            <span class="waiting-label">scoring…</span>
                        {/if}
                        {#if isWinner}
                            <span class="winner-label">Winner</span>
                        {/if}
                    </span>
                </button>
            </li>
        {/each}
    </ul>

    <div class="icon-buttons" data-testid="nav-actions">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        <IconButton title="Instructions" onclick={onShowInstructions} data-testid="instructions-btn">❓</IconButton>
        {#if resign.show}
            <!-- Wrapper carries the tooltip: disabled buttons do not show their own title in every browser. -->
            <span class="resign" title={resign.reason ?? resign.title}>
                <IconButton
                    title={resign.reason ?? resign.title}
                    aria-label={resign.reason ? `Resign unavailable: ${resign.reason}` : resign.title}
                    disabled={resign.reason !== null}
                    onclick={onResign}
                    data-testid="resign-btn">🏳️</IconButton
                >
            </span>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status" data-testid="connection-status">
        <ConnectionStatus {isConnected} connecting={isConnecting} finished={game.status === 'COMPLETED'} size="sm" />
    </div>
</nav>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Code Cracker"
    gameVersion={VERSION}
    {playerName}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .nav {
        height: 100%;
        min-height: 0;
        display: flex;
        flex-direction: column;
        padding: 0.75rem 0.5rem;
        box-sizing: border-box;
    }
    .header {
        flex-shrink: 0;
        padding: 0 0.35rem 0.65rem;
        border-bottom: 1px solid rgb(148 163 184 / 0.25);
        margin-bottom: 0.65rem;
    }
    .headline {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-soft, #7dd3fc), var(--game-accent, #38bdf8));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }
    .player-status {
        margin: 0.35rem 0 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    .secret-status {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-shrink: 0;
        padding: 0.35rem 0.35rem 0.65rem;
        margin-bottom: 0.35rem;
        border-bottom: 1px solid rgb(148 163 184 / 0.2);
    }
    .secret-label {
        font-weight: 700;
        font-size: 0.85rem;
    }
    .unlocked {
        color: #fbbf24;
        font-size: 0.75rem;
        font-weight: 600;
    }
    .locked {
        color: #4ade80;
        font-size: 0.75rem;
        font-weight: 600;
    }
    .secret-pegs {
        --peg-size-sm: 0.95rem;
        min-width: 0;
        overflow: hidden;
    }
    .section-title {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #94a3b8;
        margin: 0 0 0.5rem 0.35rem;
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        flex-shrink: 1;
        min-height: 0;
        overflow: auto;
    }
    .icon-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: 0.75rem;
        padding-top: 0.75rem;
        border-top: 1px solid rgb(148 163 184 / 0.25);
        flex-shrink: 0;
    }
    .resign {
        display: inline-flex;
    }
    .connection-status {
        flex-shrink: 0;
        margin-top: auto;
        padding: 0.5rem 0.35rem 0;
    }
    .row {
        width: 100%;
        text-align: left;
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        padding: 0.45rem 0.5rem;
        border-radius: 0.4rem;
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        cursor: default;
    }
    .row:not(:disabled) {
        cursor: pointer;
    }
    .row:not(:disabled):hover {
        background: rgb(51 65 85 / 0.5);
    }
    .row.focused {
        border-color: var(--game-accent-500, #38bdf8);
        background: rgb(56 189 248 / 0.12);
    }
    .row.waiting {
        box-shadow: inset 3px 0 0 #fbbf24;
    }
    .row.eliminated {
        opacity: 0.55;
    }
    .row.solved {
        box-shadow: inset 3px 0 0 #22c55e;
    }
    .row.winner {
        box-shadow: inset 3px 0 0 #22c55e;
        background: rgb(34 197 94 / 0.12);
    }
    .winner-label {
        color: #4ade80;
        font-weight: 700;
    }
    .name {
        font-size: 0.85rem;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        font-size: 0.7rem;
        color: #94a3b8;
    }
    .waiting-label {
        color: #fbbf24;
    }
</style>
