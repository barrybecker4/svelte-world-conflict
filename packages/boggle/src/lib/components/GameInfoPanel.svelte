<script lang="ts">
    import type { GameRecord, Player } from '$lib/game/types';
    import { isWordsWire } from '$lib/game/redact';
    import { GAME_TITLE } from '$lib/config/gameBranding';
    import { VERSION } from '$lib/version';
    import {
        AudioButton,
        Button,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        IconButton
    } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';

    interface Props {
        game: GameRecord;
        players: Player[];
        mySlotIndex: number | null;
        isConnected?: boolean;
        isGameOver?: boolean;
        onShowInstructions?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
    }

    let {
        game,
        players,
        mySlotIndex,
        isConnected = false,
        isGameOver = false,
        onShowInstructions = undefined,
        onResign = undefined,
        onLeave = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const localPlayer = $derived(
        mySlotIndex !== null ? players.find(p => p.slotIndex === mySlotIndex) : undefined
    );

    const activePlayers = $derived(players.filter(p => p.name));

    function wordCountLabel(slot: number): string {
        const entry: unknown = game.boggle.wordsBySlot[String(slot)];
        if (Array.isArray(entry)) return String(entry.length);
        if (isWordsWire(entry)) return String(entry.wordCount);
        return '0';
    }
</script>

<div class="panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : GAME_TITLE}</h1>

    <div class="word-counts">
        {#each activePlayers as player (player.slotIndex)}
            <span class="count-pill" style:--pill-color={player.color}>
                {player.name}: {wordCountLabel(player.slotIndex)} words
            </span>
        {/each}
    </div>

    {#if isGameOver && onLeave}
        <div class="action-section">
            <Button variant="primary" size="md" onclick={onLeave} customClass="leave-btn" data-testid="leave-btn">
                Play Again
            </Button>
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.COUNTDOWN_TICK} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if onResign && !isGameOver}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status-bottom" data-testid="connection-status">
        <ConnectionStatus {isConnected} size="sm" />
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
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        min-height: 100%;
    }

    .game-title {
        margin: 0 0 0.75rem;
        font-size: 1.75rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-soft), var(--game-accent));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .word-counts {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-bottom: 0.75rem;
    }

    .count-pill {
        font-size: 0.95rem;
        padding: 0.3rem 0.65rem;
        border-radius: 999px;
        background: color-mix(in srgb, var(--pill-color) 25%, #18181b);
        border: 1px solid color-mix(in srgb, var(--pill-color) 50%, #3f3f46);
    }

    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-bottom: 0.75rem;
    }

    :global(.leave-btn) {
        width: 100%;
    }

    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: auto;
    }

    .connection-status-bottom {
        margin-top: 0.75rem;
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
    }
</style>
