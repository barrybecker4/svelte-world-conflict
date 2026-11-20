<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { AiDifficulty, PlayerSlot } from '#lib/game/entities/gameTypes.js';
    import { snapGameplaySetting, TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import {
        addAISlot,
        addOpenSlot,
        createDefaultSlots,
        removeSlot,
        setSlot0Name,
        setSlotDifficulty
    } from '#lib/client/configuration/playerSlots.js';
    import { loadPlayerName, saveGameConfiguration, loadGameConfiguration } from '#lib/client/stores/clientStorage.js';
    import MapSettingsPanel from './MapSettingsPanel.svelte';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';

    const gs = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS;

    interface Props {
        onBackHome?: () => void;
        onGameCreated?: (detail: {
            playerSlots: PlayerSlot[];
            settings: { mapId: string; bulletDamage: number; tankSpeed: number; bulletSpeed: number };
        }) => Promise<void> | void;
    }

    let { onBackHome, onGameCreated }: Props = $props();

    let mapId = $state<string>(TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID);
    let playerSlots: PlayerSlot[] = $state([]);
    let bulletDamage = $state<number>(gs.BULLET_DAMAGE.default);
    let tankSpeed = $state<number>(gs.TANK_SPEED.default);
    let bulletSpeed = $state<number>(gs.BULLET_SPEED.default);
    let enableRenderInterpolation = $state(true);
    let isInitialLoad = $state(true);

    onMount(() => {
        const currentName = loadPlayerName()?.trim() || '';

        const savedConfig = loadGameConfiguration();
        if (savedConfig) {
            mapId = savedConfig.mapId ?? TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID;
            if (savedConfig.playerSlots?.length) {
                playerSlots = savedConfig.playerSlots;
            }
            if (savedConfig.bulletDamage != null) {
                bulletDamage = snapGameplaySetting(savedConfig.bulletDamage, gs.BULLET_DAMAGE);
            }
            if (savedConfig.tankSpeed != null) {
                tankSpeed = snapGameplaySetting(savedConfig.tankSpeed, gs.TANK_SPEED);
            }
            if (savedConfig.bulletSpeed != null) {
                bulletSpeed = snapGameplaySetting(savedConfig.bulletSpeed, gs.BULLET_SPEED);
            }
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
            mapId,
            playerSlots,
            bulletDamage,
            tankSpeed,
            bulletSpeed,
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

    let creating = $state(false);
    let createError = $state<string | null>(null);

    /** Single-flight: the button stays disabled with a spinner until the room exists or creation fails. */
    async function createGame() {
        if (creating) return;
        creating = true;
        createError = null;
        try {
            await onGameCreated?.({ playerSlots, settings: { mapId, bulletDamage, tankSpeed, bulletSpeed } });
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

        <Section title="Configure Tank Battle" borderBottom={true} padding="8px" />

        <Section title="Arena Map" borderBottom={true}>
            <MapSettingsPanel bind:mapId />
        </Section>

        <Section title="Game Settings" borderBottom={true}>
            <GameSettingsPanel
                {bulletDamage}
                {tankSpeed}
                {bulletSpeed}
                {enableRenderInterpolation}
                onBulletDamageChange={v => (bulletDamage = v)}
                onTankSpeedChange={v => (tankSpeed = v)}
                onBulletSpeedChange={v => (bulletSpeed = v)}
                onEnableRenderInterpolationChange={v => (enableRenderInterpolation = v)}
            />
        </Section>

        <Section title="Players ({playerSlots.length}/{TANK_BATTLE_CONSTANTS.MAX_PLAYERS})" borderBottom={true}>
            <PlayerSlotsManager {playerSlots} onRemove={handleRemoveSlot} onDifficultyChange={handleDifficultyChange} />
            <div class="slot-actions">
                <Button variant="secondary" size="sm" onclick={handleAddOpenSlot}>+ Open Slot</Button>
                <Button variant="secondary" size="sm" onclick={handleAddAIPlayer}>+ AI Tank</Button>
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
                    data-testid="create-game-btn"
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

    .create-row {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
    }

    .create-error {
        margin: 0;
        color: var(--text-error);
        font-size: var(--text-sm, 0.875rem);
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
