<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
    import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { listIdleEngineers, listIdleFactories } from '#lib/client/input/selection/index.js';
    import { playerCanCommand } from '#lib/game/ui/matchCommand.js';
    import {
        AudioButton,
        Button,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        IconButton,
        RematchActions
    } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import PlayerLeaderboard from './PlayerLeaderboard.svelte';

    interface Props {
        gameState: WarfrontState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        hasResigned?: boolean;
        isConnected?: boolean;
        /** Socket drop grace: amber "Reconnecting" instead of green Live / red Offline. */
        reconnecting?: boolean;
        /** First connection still in flight: neutral "Connecting" instead of "Offline". */
        isConnecting?: boolean;
        onResign?: () => void;
        onLeave?: () => void;
        rematchBusy?: boolean;
        rematchError?: string | null;
        hasRematch?: boolean;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onShowInstructions?: () => void;
        /** Spectators: move the camera to a surviving commander's base. */
        onWatchPlayer?: (slotIndex: number) => void;
        /** `all` is true on Shift+click: select every idle engineer instead of cycling. */
        onSelectFreeEngineer?: (all: boolean) => void;
        onSelectIdleFactory?: () => void;
        onToggleTechTree?: () => void;
        onGameSpeedChange?: (speed: number) => void;
        techTreeOpen?: boolean;
        /** Rendered directly under the players list (e.g. build/command palette). */
        afterPlayers?: Snippet;
    }

    let {
        gameState,
        localSlotIndex,
        isSpectating,
        hasResigned = false,
        isConnected = false,
        reconnecting = false,
        isConnecting = false,
        onResign = undefined,
        onLeave = undefined,
        rematchBusy = false,
        rematchError = null,
        hasRematch = false,
        onRematch = undefined,
        onJoinRematch = undefined,
        onShowInstructions = undefined,
        onWatchPlayer = undefined,
        onSelectFreeEngineer = undefined,
        onSelectIdleFactory = undefined,
        onToggleTechTree = undefined,
        onGameSpeedChange = undefined,
        techTreeOpen = false,
        afterPlayers
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const speedCfg = WARFRONT_CONSTANTS.CONFIG.GAME_SPEED;
    const localPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );
    const isFinished = $derived(gameState.phase === 'finished');
    const idleEngineerCount = $derived(listIdleEngineers(gameState, localSlotIndex).length);
    const hasFreeEngineer = $derived(idleEngineerCount > 0);
    const canSelectFreeEngineer = $derived(
        !!onSelectFreeEngineer && !isSpectating && localSlotIndex !== null && hasFreeEngineer && !isFinished
    );
    const idleFactoryCount = $derived(listIdleFactories(gameState, localSlotIndex).length);
    const hasIdleFactory = $derived(idleFactoryCount > 0);
    const canSelectIdleFactory = $derived(
        !!onSelectIdleFactory && !isSpectating && localSlotIndex !== null && hasIdleFactory && !isFinished
    );
    const canCommand = $derived(
        playerCanCommand(gameState.phase, localSlotIndex, hasResigned, isSpectating)
    );
    const showTechTreeButton = $derived(!!onToggleTechTree && (canCommand || techTreeOpen));
    const showQuickActions = $derived(
        (!!onSelectFreeEngineer && !isSpectating) ||
            (!!onSelectIdleFactory && !isSpectating) ||
            showTechTreeButton
    );
    const showGameSpeed = $derived(
        !!onGameSpeedChange &&
            !isFinished &&
            gameState.players.filter(p => !p.isAI).length === 1
    );
    const gameSpeed = $derived(gameState.gameplaySettings.gameSpeed);
</script>

<div class="panel">
    {#if isSpectating && !isFinished}
        <span class="spectate-banner">Eliminated — spectating. Click a commander to view their base.</span>
    {/if}

    {#if showQuickActions}
        <div class="quick-actions">
            {#if onSelectFreeEngineer && !isSpectating}
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canSelectFreeEngineer}
                    onclick={(e: MouseEvent) => onSelectFreeEngineer?.(e.shiftKey)}
                    customClass="select-idle-btn"
                    data-testid="select-free-engineer"
                    title="Select next idle engineer (E). Shift+click selects all idle engineers (Shift+E)"
                >
                    Select idle engineer ({idleEngineerCount})
                </Button>
            {/if}
            {#if onSelectIdleFactory && !isSpectating}
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canSelectIdleFactory}
                    onclick={onSelectIdleFactory}
                    customClass="select-idle-btn"
                    data-testid="select-idle-factory"
                    title="Select next idle factory"
                >
                    Select idle factory ({idleFactoryCount})
                </Button>
            {/if}
            {#if showTechTreeButton}
                <Button
                    variant="secondary"
                    size="sm"
                    onclick={onToggleTechTree}
                    customClass="select-idle-btn"
                    data-testid="tech-tree-hud-btn"
                    title="Tech tree (Tab)"
                >
                    Tech Tree
                </Button>
            {/if}
        </div>
    {/if}

    {#if showGameSpeed}
        <div class="speed-row">
            <label for="in-game-speed">Game speed</label>
            <input
                id="in-game-speed"
                type="range"
                min={speedCfg.min}
                max={speedCfg.max}
                step={speedCfg.step}
                value={gameSpeed}
                oninput={e => onGameSpeedChange?.(Number((e.target as HTMLInputElement).value))}
                data-testid="in-game-speed-slider"
            />
            <span class="speed-value">{gameSpeed}x</span>
        </div>
    {/if}

    <PlayerLeaderboard
        {gameState}
        {localSlotIndex}
        onWatchPlayer={(isSpectating || hasResigned) && !isFinished ? onWatchPlayer : undefined}
    />

    {#if afterPlayers}
        <div class="after-players">
            {@render afterPlayers()}
        </div>
    {/if}

    {#if isFinished && ((hasRematch && onJoinRematch) || onRematch)}
        <div class="rematch-section" data-testid="info-panel-rematch">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                {onJoinRematch}
            />
        </div>
    {/if}

    {#if (isFinished || isSpectating) && onLeave}
        <div class="action-section">
            <Button
                variant="primary"
                size="md"
                onclick={onLeave}
                customClass="leave-btn"
                data-testid="leave-button"
            >
                Leave
            </Button>
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions} data-testid="instructions-btn">❓</IconButton>
        {/if}
        {#if onResign && !hasResigned && !isFinished && !isSpectating}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-button">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status-bottom" data-testid="connection-status">
        <ConnectionStatus
            {isConnected}
            {reconnecting}
            connecting={isConnecting}
            finished={isFinished}
            size="sm"
        />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Warfront"
    gameVersion={VERSION}
    playerName={localPlayer?.name}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .panel {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        min-width: 14rem;
        min-height: 100%;
    }
    .spectate-banner {
        font-size: 0.8rem;
        color: #fbbf24;
    }
    .quick-actions {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .speed-row {
        display: grid;
        grid-template-columns: 5.5rem 1fr 2.5rem;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
    }
    .speed-row input[type='range'] {
        accent-color: var(--game-accent);
        min-width: 0;
    }
    .speed-value {
        text-align: right;
        color: var(--game-accent);
        font-variant-numeric: tabular-nums;
    }
    .after-players {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }
    :global(.select-idle-btn) {
        width: 100%;
        margin-top: 0;
    }
    .rematch-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
    }
    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-bottom: 0.75rem;
    }
    .rematch-section + .action-section {
        border-top: none;
        padding-top: 0.5rem;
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
