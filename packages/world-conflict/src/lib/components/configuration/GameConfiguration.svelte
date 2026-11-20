<script lang="ts">
    import { Button, NameInput, Panel, Section } from 'shared-ui';
    import { createEventDispatcher, onMount } from 'svelte';
    import PlayerSlots from './PlayerSlots.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';
    import MapPreviewPanel from '#lib/components/map/MapPreviewPanel.svelte';
    import {
        loadPlayerName,
        savePlayerName,
        loadGameConfiguration,
        saveGameConfiguration
    } from '#lib/client/stores/clientStorage.js';
    import { getPlayerConfig } from '#lib/game/constants/playerConfigs.js';
    import {
        defaultGameSettings,
        validateAiDifficulty,
        validateMaxTurns,
        validateTimeLimit,
        validateMapSize
    } from '#lib/game/utils/gameConfigurationUtils.js';
    import type { PlayerSlot } from '#lib/game/entities/PlayerSlot.js';

    export let onCreateGame: (gameConfig: ReturnType<typeof buildGameConfig>) => Promise<void>;

    const dispatch = createEventDispatcher();

    let gameSettings: {
        aiDifficulty: string;
        maxTurns: number;
        timeLimit: number;
        mapSize: string;
    } = { ...defaultGameSettings };
    let playerName = '';
    let playerSlots: PlayerSlot[] = [];

    let creating = false;
    let error: string | null = null;
    let mapPreviewPanel: any;
    let showNamePrompt = false;

    // Player slot state from PlayerSlotManager
    let activePlayerCount = 0;
    let hasCurrentPlayerSet = false;

    // Determine if create game button should be disabled
    $: createGameDisabled = creating || activePlayerCount < 2 || !hasCurrentPlayerSet || !playerName?.trim();

    // Warning message for create game button
    $: warning = !playerName?.trim()
        ? 'Enter your player name above before creating the game'
        : !hasCurrentPlayerSet
          ? 'The game cannot be created until you "set" yourself on one of the player slots'
          : activePlayerCount < 2
            ? 'At least 2 players are required to create a game'
            : '';

    onMount(() => {
        loadStoredPlayerName();
        loadStoredConfiguration();
        syncPlayerNameFromSetSlot();
        showNamePrompt = !playerName?.trim();
    });

    function loadStoredPlayerName() {
        const storedName = loadPlayerName();
        if (storedName?.trim()) {
            playerName = storedName.trim();
        }
    }

    function syncPlayerNameFromSetSlot() {
        if (playerName?.trim()) {
            return;
        }

        const setSlot = playerSlots.find(slot => slot.type === 'Set');
        if (setSlot?.customName?.trim()) {
            playerName = setSlot.customName.trim();
            savePlayerName(playerName);
        }
    }

    function handleNamePromptSubmit({ name }: { name: string }) {
        playerName = name.trim();
        savePlayerName(playerName);
        showNamePrompt = false;
    }

    function loadStoredConfiguration() {
        const storedConfig = loadGameConfiguration();
        if (storedConfig) {
            // Load game settings with validation
            gameSettings = {
                aiDifficulty: validateAiDifficulty(storedConfig.aiDifficulty),
                maxTurns: validateMaxTurns(storedConfig.maxTurns),
                timeLimit: validateTimeLimit(storedConfig.timeLimit),
                mapSize: validateMapSize(storedConfig.mapSize)
            };

            // Load player slots
            if (storedConfig.playerSlots && storedConfig.playerSlots.length > 0) {
                playerSlots = storedConfig.playerSlots.map(slot => {
                    const config = getPlayerConfig(slot.slotIndex);
                    return {
                        ...config,
                        slotIndex: slot.slotIndex,
                        type: slot.type,
                        customName: slot.customName ?? ''
                    } as PlayerSlot;
                });
            }
        }
    }

    // Handle updates from PlayerSlots
    function handleSlotsUpdated(event: CustomEvent) {
        const { slots, activeSlotCount, hasPlayerSet } = event.detail;
        playerSlots = slots;
        activePlayerCount = activeSlotCount;
        hasCurrentPlayerSet = hasPlayerSet;
    }

    // Handle name changes from PlayerSlots
    function handleNameChange(event: CustomEvent) {
        const { name } = event.detail;
        playerName = name;
        savePlayerName(name);
    }

    // Reactive statement to refresh map preview when map size changes
    $: if (mapPreviewPanel && gameSettings.mapSize) {
        mapPreviewPanel.refreshPreview();
    }

    // Save configuration whenever settings or slots change
    $: if (gameSettings && playerSlots.length > 0) {
        saveConfiguration();
    }

    function saveConfiguration() {
        const config = {
            aiDifficulty: gameSettings.aiDifficulty,
            maxTurns: gameSettings.maxTurns,
            timeLimit: gameSettings.timeLimit,
            mapSize: gameSettings.mapSize,
            playerSlots: playerSlots.map(slot => ({
                slotIndex: slot.slotIndex,
                type: slot.type,
                customName: slot.customName ?? ''
            }))
        };
        saveGameConfiguration(config);
    }

    async function createGame() {
        if (creating) return;

        // Additional validation before proceeding
        if (!hasCurrentPlayerSet) {
            error = 'You must "set" yourself on one of the player slots before creating the game.';
            return;
        }

        creating = true;
        error = null;

        try {
            verifyMapPreview();
            await onCreateGame(buildGameConfig());
        } catch (err) {
            error = (err as Error).message;
            creating = false;
        }
    }

    function handleBackHome() {
        dispatch('backHome');
    }

    function buildGameConfig() {
        const currentPreviewRegions = mapPreviewPanel?.getCurrentPreviewRegions();
        const currentPreviewState = mapPreviewPanel?.getCurrentPreviewState();

        if (!currentPreviewRegions || currentPreviewRegions.length === 0) {
            throw new Error('No map preview available. Please wait for map to load.');
        }

        const updatedPlayerSlots = playerSlots.map(slot => ({
            ...slot,
            name: slot.type === 'Set' ? slot.customName : slot.defaultName
        }));

        return {
            playerName: playerName?.trim() || '',
            settings: gameSettings,
            playerSlots: updatedPlayerSlots,
            selectedMapRegions: currentPreviewRegions.map((region: any) => (region.toJSON ? region.toJSON() : region)),
            selectedMapState: currentPreviewState
        };
    }

    function verifyMapPreview() {
        if (!mapPreviewPanel?.hasValidPreview()) {
            throw new Error('Map preview is not ready. Please wait or click "New Map" to generate one.');
        }
    }
</script>

<div class="game-configuration">
    {#if showNamePrompt}
        <div class="name-prompt">
            <NameInput
                value={playerName}
                title="Enter Your Name"
                placeholder="Player name..."
                buttonText="Continue"
                autofocus={true}
                onsubmit={handleNamePromptSubmit}
            />
        </div>
    {:else}
        <div class="configuration-main">
            <!-- Left Panel: Configuration -->
            <Panel variant="dark" blur={true} customClass="config-panel">
                <div class="config-nav">
                    <Button variant="ghost" size="sm" onclick={handleBackHome}>Home</Button>
                </div>
                <Section title="Setup" borderBottom={true} padding="8px"></Section>

                <PlayerSlots
                    bind:slots={playerSlots}
                    bind:playerName
                    on:update={handleSlotsUpdated}
                    on:nameChange={handleNameChange}
                />

                <Section title="" borderBottom={true}>
                    <GameSettingsPanel bind:gameSettings />
                </Section>

                <Section title="" borderBottom={false}>
                    {#if error}
                        <div class="error-message">{error}</div>
                    {/if}

                    <Button
                        variant="primary"
                        size="md"
                        disabled={createGameDisabled}
                        loading={creating}
                        onclick={createGame}
                        title={warning}
                        data-testid="create-game-btn"
                    >
                        {creating ? 'Creating Game…' : 'Create Game'}
                    </Button>
                </Section>
            </Panel>

            <!-- Right Panel: Map Preview -->
            <MapPreviewPanel
                bind:this={mapPreviewPanel}
                mapSize={gameSettings.mapSize as 'Small' | 'Medium' | 'Large'}
                playerCount={Math.max(activePlayerCount, 2)}
                {playerSlots}
            />
        </div>
    {/if}
</div>

<style>
    /* Main container - only component-specific styling */
    .game-configuration {
        min-height: 100vh;
        background: linear-gradient(135deg, var(--color-gray-800, #1e293b) 0%, var(--color-gray-700, #334155) 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-5, 20px);
    }

    .name-prompt {
        width: 100%;
        max-width: 420px;
    }

    .configuration-main {
        display: flex;
        gap: var(--space-8, 32px);
        width: 100%;
        height: 80vh;
        min-height: 600px;
    }

    :global(.config-panel) {
        min-width: 400px;
        max-height: 100%;
        flex-direction: column;
        display: flex;
    }

    .config-nav {
        display: flex;
        justify-content: space-between;
        gap: var(--space-3, 12px);
        margin-bottom: var(--space-2, 8px);
    }

    .error-message {
        color: var(--color-red-400, #f87171);
        font-size: var(--text-sm, 0.875rem);
        margin-bottom: var(--space-3, 12px);
        padding: var(--space-2, 8px);
        background: rgba(248, 113, 113, 0.1);
        border-radius: var(--border-radius-md, 6px);
        border-left: 3px solid var(--color-red-400, #f87171);
    }

    /* Target the last section's content specifically for button centering */
    :global(.config-panel .section-base:last-child .section-content) {
        display: flex;
        justify-content: center;
    }
</style>
