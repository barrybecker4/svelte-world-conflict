<script lang="ts">
    import { createEventDispatcher, onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { PlayerSlot } from '$lib/game/entities/gameTypes';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { getPlayerDefaultName } from '$lib/game/constants/playerConfigs';
    import { loadPlayerName, savePlayerName, saveGameConfiguration, loadGameConfiguration } from '$lib/client/stores/clientStorage';
    import { NameInput } from 'shared-ui';
    import MapSettingsPanel from './MapSettingsPanel.svelte';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';

    const dispatch = createEventDispatcher();

    let showNamePrompt = $state(false);
    let mapId = $state<string>(TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID);
    let playerSlots: PlayerSlot[] = $state([]);
    let isInitialLoad = $state(true);

    onMount(() => {
        const storedName = loadPlayerName();
        showNamePrompt = !storedName?.trim();
        const currentName = storedName?.trim() || '';

        const savedConfig = loadGameConfiguration();
        if (savedConfig) {
            mapId = savedConfig.mapId ?? TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID;
            if (savedConfig.playerSlots?.length) {
                playerSlots = savedConfig.playerSlots;
            }
        }

        if (playerSlots.length === 0) {
            playerSlots = [
                { slotIndex: 0, type: 'Set', name: currentName },
                { slotIndex: 1, type: 'AI', name: getPlayerDefaultName(1), difficulty: 'easy' }
            ];
        }

        isInitialLoad = false;
    });

    $effect(() => {
        if (isInitialLoad) return;
        saveGameConfiguration({ mapId, playerSlots });
    });

    function handleNameSubmit({ name: submittedName }: { name: string }) {
        savePlayerName(submittedName.trim());
        playerSlots = playerSlots.map(slot =>
            slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name: submittedName.trim() } : slot
        );
        showNamePrompt = false;
    }

    function getNextSlotIndex(): number {
        const used = new Set(playerSlots.map(s => s.slotIndex));
        for (let i = 0; i < TANK_BATTLE_CONSTANTS.MAX_PLAYERS; i++) {
            if (!used.has(i)) return i;
        }
        return TANK_BATTLE_CONSTANTS.MAX_PLAYERS - 1;
    }

    function addOpenSlot() {
        if (playerSlots.length >= TANK_BATTLE_CONSTANTS.MAX_PLAYERS) return;
        const idx = getNextSlotIndex();
        playerSlots = [...playerSlots, { slotIndex: idx, type: 'Open' }];
    }

    function addAIPlayer() {
        if (playerSlots.length >= TANK_BATTLE_CONSTANTS.MAX_PLAYERS) return;
        const idx = getNextSlotIndex();
        playerSlots = [
            ...playerSlots,
            { slotIndex: idx, type: 'AI', name: getPlayerDefaultName(idx), difficulty: 'easy' }
        ];
    }

    function removeSlot(slotIndex: number) {
        if (slotIndex === 0 || playerSlots.length <= TANK_BATTLE_CONSTANTS.MIN_PLAYERS) return;
        playerSlots = playerSlots.filter(s => s.slotIndex !== slotIndex);
    }

    function handleDifficultyChange(slotIndex: number, difficulty: import('$lib/game/entities/gameTypes').AiDifficulty) {
        playerSlots = playerSlots.map(s => (s.slotIndex === slotIndex ? { ...s, difficulty } : s));
    }

    function createGame() {
        dispatch('gameCreated', {
            playerSlots,
            settings: { mapId }
        });
    }

    function handleBackHome() {
        dispatch('backHome');
    }
</script>

{#if showNamePrompt}
    <div class="name-entry-screen">
        <NameInput onsubmit={handleNameSubmit} title="Enter Your Callsign" />
    </div>
{:else}
    <div class="game-configuration">
        <Panel variant="dark" blur={true} customClass="config-panel">
            <div class="config-nav">
                <Button variant="ghost" size="sm" onclick={handleBackHome}>Home</Button>
                <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
            </div>

            <Section title="Configure Battle" borderBottom={true} padding="8px" />

            <Section title="Arena Map" borderBottom={true}>
                <MapSettingsPanel bind:mapId onMapChange={id => (mapId = id)} />
            </Section>

            <Section
                title="Players ({playerSlots.length}/{TANK_BATTLE_CONSTANTS.MAX_PLAYERS})"
                borderBottom={true}
            >
                <PlayerSlotsManager
                    {playerSlots}
                    onRemove={removeSlot}
                    onDifficultyChange={handleDifficultyChange}
                />
                <div class="slot-actions">
                    <Button variant="secondary" size="sm" onclick={addOpenSlot}>+ Open Slot</Button>
                    <Button variant="secondary" size="sm" onclick={addAIPlayer}>+ AI Tank</Button>
                </div>
            </Section>

            <Section title="" borderBottom={false}>
                <Button variant="primary" size="md" onclick={createGame} customClass="create-btn">
                    Launch Battle
                </Button>
            </Section>
        </Panel>
    </div>
{/if}

<style>
    .name-entry-screen {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: linear-gradient(135deg, var(--bg-lobby-overlay) 0%, var(--bg-lobby) 100%);
    }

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
        max-width: 520px;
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

    :global(.create-btn) {
        width: 100%;
    }

    :global(.config-panel .section-base:last-child .section-content) {
        display: flex;
        justify-content: center;
    }
</style>
