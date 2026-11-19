<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { AiDifficulty, PlayerSlot } from '#lib/game/entities/gameTypes.js';
    import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import {
        addAISlot,
        addOpenSlot,
        createDefaultSlots,
        removeSlot,
        setSlot0Name,
        setSlotDifficulty
    } from '#lib/client/configuration/playerSlots.js';
    import { loadPlayerName, saveGameConfiguration, loadGameConfiguration } from '#lib/client/stores/clientStorage.js';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';

    const cfg = SPACE_WAR_CONSTANTS.CONFIG;

    interface Props {
        onBackHome?: () => void;
        onGameCreated?: (detail: {
            playerSlots: PlayerSlot[];
            settings: {
                planetCount: number;
                worldWidth: number;
                worldHeight: number;
                gravityMultiplier: number;
                phaserRange: number;
                shipMaxSpeed: number;
                shipThrustAccel: number;
                respawnDelaySec: number;
                matchMinutes: number;
            };
        }) => void;
    }

    let { onBackHome, onGameCreated }: Props = $props();

    let playerSlots: PlayerSlot[] = $state([]);
    let planetCount = $state<number>(cfg.PLANET_COUNT.default);
    let worldWidth = $state<number>(cfg.WORLD_WIDTH.default);
    let worldHeight = $state<number>(cfg.WORLD_HEIGHT.default);
    let gravityMultiplier = $state<number>(cfg.GRAVITY_MULTIPLIER.default);
    let phaserRange = $state<number>(cfg.PHASER_RANGE.default);
    let shipMaxSpeed = $state<number>(cfg.SHIP_MAX_SPEED.default);
    let shipThrustAccel = $state<number>(cfg.SHIP_THRUST_ACCEL.default);
    let respawnDelaySec = $state<number>(cfg.RESPAWN_DELAY_SEC.default);
    let matchMinutes = $state<number>(cfg.MATCH_MINUTES.default);
    let enableRenderInterpolation = $state(true);
    let isInitialLoad = $state(true);

    onMount(() => {
        const currentName = loadPlayerName()?.trim() || '';
        const savedConfig = loadGameConfiguration();
        if (savedConfig) {
            if (savedConfig.playerSlots?.length) playerSlots = savedConfig.playerSlots;
            if (savedConfig.planetCount != null) planetCount = savedConfig.planetCount;
            if (savedConfig.worldWidth != null) worldWidth = savedConfig.worldWidth;
            if (savedConfig.worldHeight != null) worldHeight = savedConfig.worldHeight;
            if (savedConfig.gravityMultiplier != null) gravityMultiplier = savedConfig.gravityMultiplier;
            if (savedConfig.phaserRange != null) phaserRange = savedConfig.phaserRange;
            if (savedConfig.shipMaxSpeed != null) shipMaxSpeed = savedConfig.shipMaxSpeed;
            if (savedConfig.shipThrustAccel != null) shipThrustAccel = savedConfig.shipThrustAccel;
            if (savedConfig.respawnDelaySec != null) respawnDelaySec = savedConfig.respawnDelaySec;
            if (savedConfig.matchMinutes != null) matchMinutes = savedConfig.matchMinutes;
            if (savedConfig.enableRenderInterpolation != null) {
                enableRenderInterpolation = savedConfig.enableRenderInterpolation;
            }
        }
        if (playerSlots.length === 0) {
            playerSlots = createDefaultSlots(currentName);
        } else if (currentName) {
            playerSlots = setSlot0Name(playerSlots, currentName);
        }
        if (playerSlots.length === 2 && playerSlots[0]?.type === 'Set' && playerSlots[1]?.type === 'AI') {
            playerSlots = playerSlots.map(slot => (slot.slotIndex === 1 ? { slotIndex: 1, type: 'Open' } : slot));
        }
        isInitialLoad = false;
    });

    $effect(() => {
        if (isInitialLoad) return;
        saveGameConfiguration({
            playerSlots,
            planetCount,
            worldWidth,
            worldHeight,
            gravityMultiplier,
            phaserRange,
            shipMaxSpeed,
            shipThrustAccel,
            respawnDelaySec,
            matchMinutes,
            enableRenderInterpolation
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

    function createGame() {
        onGameCreated?.({
            playerSlots,
            settings: {
                planetCount,
                worldWidth,
                worldHeight,
                gravityMultiplier,
                phaserRange,
                shipMaxSpeed,
                shipThrustAccel,
                respawnDelaySec,
                matchMinutes
            }
        });
    }
</script>

<div class="game-configuration">
    <Panel variant="dark" blur={true} customClass="config-panel">
        <div class="config-nav">
            <Button variant="ghost" size="sm" onclick={() => onBackHome?.()}>Home</Button>
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        </div>

        <Section title="Configure Space War" borderBottom={true} padding="8px" />

        <Section title="" borderBottom={true} padding="0">
            <details class="world-settings-details">
                <summary class="world-settings-summary">World Settings</summary>
                <div class="world-settings-panel">
                    <GameSettingsPanel
                        {planetCount}
                        {worldWidth}
                        {worldHeight}
                        {gravityMultiplier}
                        {phaserRange}
                        {shipMaxSpeed}
                        {shipThrustAccel}
                        {respawnDelaySec}
                        {matchMinutes}
                        {enableRenderInterpolation}
                        onPlanetCountChange={v => (planetCount = v)}
                        onWorldWidthChange={v => (worldWidth = v)}
                        onWorldHeightChange={v => (worldHeight = v)}
                        onGravityMultiplierChange={v => (gravityMultiplier = v)}
                        onPhaserRangeChange={v => (phaserRange = v)}
                        onShipMaxSpeedChange={v => (shipMaxSpeed = v)}
                        onShipThrustAccelChange={v => (shipThrustAccel = v)}
                        onRespawnDelayChange={v => (respawnDelaySec = v)}
                        onMatchMinutesChange={v => (matchMinutes = v)}
                        onEnableRenderInterpolationChange={v => (enableRenderInterpolation = v)}
                    />
                </div>
            </details>
        </Section>

        <Section title="Players ({playerSlots.length}/{SPACE_WAR_CONSTANTS.MAX_PLAYERS})" borderBottom={true}>
            <PlayerSlotsManager {playerSlots} onRemove={handleRemoveSlot} onDifficultyChange={handleDifficultyChange} />
            <div class="slot-actions">
                <Button variant="secondary" size="sm" onclick={handleAddOpenSlot}>+ Open Slot</Button>
                <Button variant="secondary" size="sm" onclick={handleAddAIPlayer}>+ AI Ship</Button>
            </div>
        </Section>

        <Section title="" borderBottom={false}>
            <Button
                variant="primary"
                size="md"
                onclick={createGame}
                customClass="create-btn"
                data-testid="create-game-button"
            >
                Create Game
            </Button>
        </Section>
    </Panel>
</div>

<style>
    .game-configuration {
        min-height: 100vh;
        background: linear-gradient(135deg, var(--color-gray-800, #1e293b) 0%, var(--color-gray-700, #334155) 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-5, 20px);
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
        margin-bottom: var(--space-2, 8px);
    }
    .slot-actions {
        display: flex;
        gap: 0.5rem;
        margin-top: 0.75rem;
        flex-wrap: wrap;
    }
    .world-settings-details {
        padding: 16px;
    }
    .world-settings-summary {
        list-style: none;
        cursor: pointer;
        margin: 0;
        color: var(--text-primary);
        font-size: 1.1rem;
        font-weight: 600;
        line-height: 1.4;
        user-select: none;
    }
    .world-settings-summary::-webkit-details-marker {
        display: none;
    }
    .world-settings-summary::before {
        content: '\25b8';
        display: inline-block;
        margin-right: 0.35rem;
        font-size: 0.75em;
        transition: transform 0.15s ease;
    }
    .world-settings-details[open] .world-settings-summary::before {
        transform: rotate(90deg);
    }
    .world-settings-details[open] .world-settings-summary {
        margin-bottom: 0.5rem;
    }
    .world-settings-panel {
        padding-top: 0.25rem;
    }
    :global(.config-panel .section-base:last-child .section-content) {
        display: flex;
        justify-content: center;
    }
    :global(.create-btn) {
        width: 100%;
        max-width: 16rem;
    }
</style>
