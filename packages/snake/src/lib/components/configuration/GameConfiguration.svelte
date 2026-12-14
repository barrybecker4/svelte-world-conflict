<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { AiDifficulty, GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
    import type { BoardPreset, FoodKind, HeadOnMode } from '#lib/game/constants/gameConstants.js';
    import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import {
        addAISlot,
        addOpenSlot,
        createDefaultSlots,
        removeSlot,
        setSlot0Name,
        setSlotDifficulty
    } from '#lib/client/configuration/playerSlots.js';
    import { loadPlayerName, saveGameConfiguration, loadGameConfiguration } from '#lib/client/stores/clientStorage.js';
    import { clampGameSettings, defaultGameSettings } from '#lib/game/settings/resolveSettings.js';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';

    interface Props {
        onBackHome?: () => void;
        onEditName?: () => void;
        onGameCreated?: (detail: { playerSlots: PlayerSlot[]; settings: GameSettings }) => void | Promise<void>;
    }

    let { onBackHome, onEditName, onGameCreated }: Props = $props();
    let creating = $state(false);
    let createError = $state<string | null>(null);

    const defaults = defaultGameSettings();
    let playerSlots: PlayerSlot[] = $state([]);
    let boardPreset = $state<BoardPreset>(defaults.boardPreset);
    let boardWidth = $state<number>(SNAKE_CONSTANTS.CUSTOM_BOARD.width.default);
    let boardHeight = $state<number>(SNAKE_CONSTANTS.CUSTOM_BOARD.height.default);
    let speed = $state(defaults.speed);
    let snakeThickness = $state(defaults.snakeThickness);
    let growthPerFood = $state(defaults.growthPerFood);
    let turnAngleDegrees = $state(defaults.turnAngleDegrees);
    let foodCount = $state(defaults.foodCount);
    let foodKind = $state<FoodKind>(defaults.foodKind);
    let wrapBoard = $state(defaults.wrapBoard);
    let headOnMode = $state<HeadOnMode>(defaults.headOnMode);
    let totalRounds = $state(defaults.totalRounds);
    let isInitialLoad = $state(true);

    const hostName = $derived(playerSlots.find(s => s.slotIndex === 0 && s.type === 'Set')?.name?.trim() || '');

    onMount(() => {
        const currentName = loadPlayerName()?.trim() || '';
        const savedConfig = loadGameConfiguration();
        if (savedConfig?.settings) {
            const s = clampGameSettings(savedConfig.settings);
            boardPreset = s.boardPreset;
            boardWidth = s.boardWidth ?? boardWidth;
            boardHeight = s.boardHeight ?? boardHeight;
            speed = s.speed;
            snakeThickness = s.snakeThickness;
            growthPerFood = s.growthPerFood;
            turnAngleDegrees = s.turnAngleDegrees;
            foodCount = s.foodCount;
            foodKind = s.foodKind;
            wrapBoard = s.wrapBoard;
            headOnMode = s.headOnMode;
            totalRounds = s.totalRounds;
        }
        if (savedConfig?.playerSlots?.length) {
            playerSlots = savedConfig.playerSlots;
        }

        if (playerSlots.length === 0) {
            playerSlots = createDefaultSlots(currentName);
        } else if (currentName) {
            playerSlots = setSlot0Name(playerSlots, currentName);
        }

        isInitialLoad = false;
    });

    function currentSettings(): GameSettings {
        return {
            boardPreset,
            boardWidth,
            boardHeight,
            speed,
            snakeThickness,
            growthPerFood,
            turnAngleDegrees,
            foodCount,
            foodKind,
            wrapBoard,
            headOnMode,
            totalRounds
        };
    }

    $effect(() => {
        if (isInitialLoad) return;
        saveGameConfiguration({
            playerSlots,
            settings: currentSettings()
        });
    });

    function handleAddOpenSlot() {
        const next = addOpenSlot(playerSlots);
        if (next) playerSlots = next;
    }

    function handleAddAIPlayer() {
        const next = addAISlot(playerSlots);
        if (next) playerSlots = next;
    }

    function handleRemoveSlot(slotIndex: number) {
        const next = removeSlot(playerSlots, slotIndex);
        if (next) playerSlots = next;
    }

    function handleDifficultyChange(slotIndex: number, difficulty: AiDifficulty) {
        playerSlots = setSlotDifficulty(playerSlots, slotIndex, difficulty);
    }

    async function createGame() {
        if (creating) return;
        creating = true;
        createError = null;
        try {
            await onGameCreated?.({ playerSlots, settings: currentSettings() });
        } catch (err) {
            createError = err instanceof Error ? err.message : 'Failed to create game';
        } finally {
            creating = false;
        }
    }
</script>

<div class="game-configuration">
    <Panel variant="dark" blur={true} customClass="config-panel">
        <div class="config-nav">
            <Button variant="ghost" size="sm" onclick={() => onBackHome?.()}>Home</Button>
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        </div>

        <Section title="Configure Snake" borderBottom={true} padding="8px" />

        <Section title="" borderBottom={true} padding="0">
            <details class="arena-settings-details" data-testid="arena-settings">
                <summary class="arena-settings-summary">
                    Arena Settings
                    <span class="arena-settings-meta">{boardPreset} · {wrapBoard ? 'wrap' : 'walls'}</span>
                </summary>
                <div class="arena-settings-panel">
                    <GameSettingsPanel
                        {boardPreset}
                        {boardWidth}
                        {boardHeight}
                        {speed}
                        {snakeThickness}
                        {growthPerFood}
                        {turnAngleDegrees}
                        {foodCount}
                        {foodKind}
                        bind:wrapBoard
                        {headOnMode}
                        {totalRounds}
                        onBoardPresetChange={v => (boardPreset = v)}
                        onBoardWidthChange={v => (boardWidth = v)}
                        onBoardHeightChange={v => (boardHeight = v)}
                        onSpeedChange={v => (speed = v)}
                        onThicknessChange={v => (snakeThickness = v)}
                        onGrowthChange={v => (growthPerFood = v)}
                        onTurnAngleChange={v => (turnAngleDegrees = v)}
                        onFoodCountChange={v => (foodCount = v)}
                        onFoodKindChange={v => (foodKind = v)}
                        onHeadOnChange={v => (headOnMode = v)}
                        onRoundsChange={v => (totalRounds = v)}
                    />
                </div>
            </details>
        </Section>

        <Section title="Players ({playerSlots.length}/{SNAKE_CONSTANTS.MAX_PLAYERS})" borderBottom={true}>
            {#if onEditName && hostName}
                <p class="host-name-row" data-testid="host-name-row">
                    You are hosting as <strong>{hostName}</strong>
                    <Button variant="ghost" size="sm" onclick={onEditName} data-testid="change-host-name">
                        Change name
                    </Button>
                </p>
            {/if}
            <PlayerSlotsManager {playerSlots} onRemove={handleRemoveSlot} onDifficultyChange={handleDifficultyChange} />
            <div class="slot-actions">
                <Button variant="secondary" size="sm" onclick={handleAddOpenSlot}>+ Open Slot</Button>
                <Button variant="secondary" size="sm" onclick={handleAddAIPlayer}>+ AI Snake</Button>
            </div>
        </Section>

        <Section title="" borderBottom={false}>
            <div class="create-row">
                <Button
                    variant="primary"
                    size="md"
                    onclick={createGame}
                    loading={creating}
                    disabled={creating}
                    customClass="create-btn"
                    data-testid="create-game-button"
                >
                    {creating ? 'Creating…' : 'Create Game'}
                </Button>
                {#if createError}
                    <p class="create-error" role="alert">{createError}</p>
                {/if}
            </div>
        </Section>
    </Panel>
</div>

<style>
    .game-configuration {
        flex: 1;
        min-height: 0;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 1rem;
        padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
        box-sizing: border-box;
        overflow-y: auto;
    }
    @media (min-width: 640px) {
        .game-configuration {
            align-items: center;
        }
    }
    :global(.config-panel) {
        width: 100%;
        max-width: 600px;
        flex-direction: column;
        display: flex;
    }
    .config-nav {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.5rem;
    }
    .host-name-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
        margin: 0 0 0.75rem;
        font-size: 0.9rem;
        color: var(--text-secondary);
    }

    .slot-actions {
        display: flex;
        gap: 0.5rem;
        margin-top: 0.75rem;
        flex-wrap: wrap;
    }
    .arena-settings-details {
        padding: 16px;
    }
    .arena-settings-summary {
        list-style: none;
        cursor: pointer;
        margin: 0;
        color: var(--text-primary);
        font-size: 1.1rem;
        font-weight: 600;
        line-height: 1.4;
        user-select: none;
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .arena-settings-meta {
        font-size: 0.8rem;
        font-weight: 500;
        color: var(--text-tertiary, #94a3b8);
        text-transform: lowercase;
    }
    .arena-settings-summary::-webkit-details-marker {
        display: none;
    }
    .arena-settings-summary::before {
        content: '\25b8';
        display: inline-block;
        margin-right: 0.35rem;
        font-size: 0.75em;
        transition: transform 0.15s ease;
    }
    .arena-settings-details[open] .arena-settings-summary::before {
        transform: rotate(90deg);
    }
    .arena-settings-details[open] .arena-settings-summary {
        margin-bottom: 0.5rem;
    }
    .arena-settings-panel {
        padding-top: 0.25rem;
    }
    .create-row {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
    }
    .create-error {
        margin: 0;
        color: var(--text-error, #f87171);
        font-size: 0.875rem;
        text-align: center;
    }
    :global(.create-btn) {
        width: 100%;
        max-width: 16rem;
    }
    :global(.config-panel .section-base:last-child .section-content) {
        display: flex;
        justify-content: center;
    }
</style>
