<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { AiDifficulty, PlayerSlot } from '$lib/game/entities/gameTypes';
    import { isRenderMethod, SPLASH_CONSTANTS, type RenderMethod } from '$lib/game/constants/gameConstants';
    import {
        addAISlot,
        addOpenSlot,
        createDefaultSlots,
        removeSlot,
        setSlot0Name,
        setSlotDifficulty
    } from '$lib/client/configuration/playerSlots';
    import { loadPlayerName, saveGameConfiguration, loadGameConfiguration } from '$lib/client/storage/clientStorage';
    import { SPLASH_COPY } from '$lib/game/constants/splashCopy';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';

    const cfg = SPLASH_CONSTANTS.CONFIG;

    interface Props {
        onBackHome?: () => void;
        onGameCreated?: (detail: {
            playerSlots: PlayerSlot[];
            settings: {
                matchMinutes: number;
                renderMethod: RenderMethod;
                powerRegenPerSec: number;
                spawnSpeed: number;
                viscosity: number;
                maxParticles: number;
                gridN: number;
            };
        }) => void;
    }

    let { onBackHome, onGameCreated }: Props = $props();

    let playerSlots: PlayerSlot[] = $state([]);
    let matchMinutes = $state<number>(cfg.MATCH_MINUTES.default);
    let renderMethod = $state<RenderMethod>(cfg.RENDER_METHOD.default);
    let powerRegenPerSec = $state<number>(cfg.POWER_REGEN_PER_SEC.default);
    let spawnSpeed = $state<number>(cfg.SPAWN_SPEED.default);
    let viscosity = $state<number>(cfg.VISCOSITY.default);
    let maxParticles = $state<number>(cfg.MAX_PARTICLES.default);
    let gridN = $state<number>(cfg.GRID_N.default);
    let isInitialLoad = $state(true);

    onMount(() => {
        const currentName = loadPlayerName()?.trim() || '';
        const savedConfig = loadGameConfiguration();
        if (savedConfig) {
            if (savedConfig.playerSlots?.length) playerSlots = savedConfig.playerSlots;
            if (savedConfig.matchMinutes != null) matchMinutes = savedConfig.matchMinutes;
            if (isRenderMethod(savedConfig.renderMethod)) renderMethod = savedConfig.renderMethod;
            if (
                typeof savedConfig.powerRegenPerSec === 'number' &&
                Number.isFinite(savedConfig.powerRegenPerSec)
            ) {
                powerRegenPerSec = savedConfig.powerRegenPerSec;
            }
            if (
                typeof savedConfig.spawnSpeed === 'number' &&
                Number.isFinite(savedConfig.spawnSpeed)
            ) {
                spawnSpeed = savedConfig.spawnSpeed;
            }
            if (
                typeof savedConfig.viscosity === 'number' &&
                Number.isFinite(savedConfig.viscosity)
            ) {
                viscosity = savedConfig.viscosity;
            }
            if (
                typeof savedConfig.maxParticles === 'number' &&
                Number.isFinite(savedConfig.maxParticles)
            ) {
                maxParticles = savedConfig.maxParticles;
            }
            if (typeof savedConfig.gridN === 'number' && Number.isFinite(savedConfig.gridN)) {
                gridN = savedConfig.gridN;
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
            matchMinutes,
            renderMethod,
            powerRegenPerSec,
            spawnSpeed,
            viscosity,
            maxParticles,
            gridN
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
                matchMinutes,
                renderMethod,
                powerRegenPerSec,
                spawnSpeed,
                viscosity,
                maxParticles,
                gridN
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

        <Section title="Configure {SPLASH_COPY.gameTitle}" borderBottom={true} padding="8px" />

        <Section title="" borderBottom={true} padding="0">
            <details class="world-settings-details">
                <summary class="world-settings-summary">Match Settings</summary>
                <div class="world-settings-panel">
                    <GameSettingsPanel
                        {matchMinutes}
                        {renderMethod}
                        {powerRegenPerSec}
                        {spawnSpeed}
                        {viscosity}
                        {maxParticles}
                        {gridN}
                        onMatchMinutesChange={v => (matchMinutes = v)}
                        onRenderMethodChange={v => (renderMethod = v)}
                        onPowerRegenPerSecChange={v => (powerRegenPerSec = v)}
                        onSpawnSpeedChange={v => (spawnSpeed = v)}
                        onViscosityChange={v => (viscosity = v)}
                        onMaxParticlesChange={v => (maxParticles = v)}
                        onGridNChange={v => (gridN = v)}
                    />
                </div>
            </details>
        </Section>

        <Section title="Players ({playerSlots.length}/{SPLASH_CONSTANTS.MAX_PLAYERS})" borderBottom={true}>
            <PlayerSlotsManager {playerSlots} onRemove={handleRemoveSlot} onDifficultyChange={handleDifficultyChange} />
            <div class="slot-actions">
                <Button variant="secondary" size="sm" onclick={handleAddOpenSlot}>+ Open Slot</Button>
                <Button variant="secondary" size="sm" onclick={handleAddAIPlayer}>+ AI Player</Button>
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
