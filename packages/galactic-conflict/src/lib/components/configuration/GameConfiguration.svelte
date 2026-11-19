<script lang="ts">
    import { createEventDispatcher, onMount } from 'svelte';
    import type { PlayerSlot, GameSettings, AiDifficulty } from '#lib/game/entities/gameTypes.js';
    import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';
    import {
        loadPlayerName,
        savePlayerName,
        saveGameConfiguration,
        loadGameConfiguration
    } from '#lib/client/stores/clientStorage.js';
    import { resolveLobbyPlayerName, withCreatorPlayerName } from '#lib/client/lobbyPlayerName.js';
    import { AudioButton, NameInput, SoundTestModal } from 'shared-ui';
    import { audioSystem, SOUNDS, SOUND_ICONS } from '#lib/client/audio/index.js';
    import GalaxySettingsPanel from './GalaxySettingsPanel.svelte';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';

    const dispatch = createEventDispatcher();

    let {
        platformDisplayName = null,
        allowExpertDifficulty = false
    }: {
        /** SSO display name from account platform (optional). */
        platformDisplayName?: string | null;
        /** Registered perk: Expert AI difficulty. */
        allowExpertDifficulty?: boolean;
    } = $props();

    let showSoundTestModal = $state(false);
    let showNamePrompt = $state(false);

    // Convert SNAKE_CASE to Title Case
    function formatSoundName(key: string): string {
        return key
            .split('_')
            .map(word => word.charAt(0) + word.slice(1).toLowerCase())
            .join(' ');
    }

    // Generate sound list from SOUNDS constant
    const soundList = $derived(
        Object.keys(SOUNDS).map(key => ({
            key,
            name: formatSoundName(key),
            icon: SOUND_ICONS[key] || '🔊'
        }))
    );

    async function handlePlaySound(soundKey: string) {
        const soundType = SOUNDS[soundKey as keyof typeof SOUNDS];
        await audioSystem.playSound(soundType);
    }

    // Default game settings from constants
    const defaultSettings = {
        neutralPlanetCount: GALACTIC_CONSTANTS.DEFAULT_NEUTRAL_PLANET_COUNT,
        gameDuration: GALACTIC_CONSTANTS.DEFAULT_GAME_DURATION_MINUTES,
        armadaSpeed: GALACTIC_CONSTANTS.DEFAULT_ARMADA_SPEED,
        productionRate: GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE,
        neutralShipsMin: GALACTIC_CONSTANTS.NEUTRAL_SHIPS_MIN,
        neutralShipsMultiplierMax: GALACTIC_CONSTANTS.NEUTRAL_SHIPS_MULTIPLIER_MAX
    };

    // Game settings - initialize with defaults, will be overridden by saved config if available
    let neutralPlanetCount = $state<number>(defaultSettings.neutralPlanetCount);
    let gameDuration = $state<number>(defaultSettings.gameDuration);
    let armadaSpeed = $state<number>(defaultSettings.armadaSpeed);
    let neutralShipsMin = $state<number>(defaultSettings.neutralShipsMin);
    let neutralShipsMultiplierMax = $state<number>(defaultSettings.neutralShipsMultiplierMax);
    let productionRate = $state<number>(defaultSettings.productionRate);

    // Dynamic player slots - start with creator and one AI player
    let playerSlots: PlayerSlot[] = $state([]);
    let nextSlotIndex = 0; // Tracks the next available slot index for color assignment
    let isInitialLoad = $state(true); // Flag to prevent saving during initial load

    // Initialize slots and load saved configuration on mount
    onMount(() => {
        const resolved = resolveLobbyPlayerName(loadPlayerName(), platformDisplayName);
        if (resolved.prefilledFromPlatform || resolved.nameConfirmed) {
            savePlayerName(resolved.playerName);
        }
        showNamePrompt = !resolved.nameConfirmed;
        const currentName = resolved.playerName;

        // Load saved game configuration
        const savedConfig = loadGameConfiguration();
        if (savedConfig) {
            // Apply saved slider values
            neutralPlanetCount = savedConfig.neutralPlanetCount;
            gameDuration = savedConfig.gameDuration;
            armadaSpeed = savedConfig.armadaSpeed;
            productionRate = savedConfig.productionRate;
            neutralShipsMin = savedConfig.neutralShipsMin;
            neutralShipsMultiplierMax = savedConfig.neutralShipsMultiplierMax;

            // Load saved player slots if available
            if (savedConfig.playerSlots && savedConfig.playerSlots.length > 0) {
                playerSlots = withCreatorPlayerName(savedConfig.playerSlots, currentName);
                // Find the highest slot index to set nextSlotIndex
                nextSlotIndex = Math.max(...playerSlots.map(s => s.slotIndex), -1) + 1;
            } else {
                // Default: Creator slot (index 0) and default AI opponent
                playerSlots = [
                    {
                        slotIndex: 0,
                        type: 'Set',
                        name: currentName
                    },
                    {
                        slotIndex: 1,
                        type: 'AI',
                        name: getPlayerDefaultName(1),
                        difficulty: 'easy'
                    }
                ];
                nextSlotIndex = 2;
            }
        } else {
            // No saved config: Creator slot (index 0) and default AI opponent
            playerSlots = [
                {
                    slotIndex: 0,
                    type: 'Set',
                    name: currentName
                },
                {
                    slotIndex: 1,
                    type: 'AI',
                    name: getPlayerDefaultName(1),
                    difficulty: 'easy'
                }
            ];
            nextSlotIndex = 2;
        }

        if (!allowExpertDifficulty) {
            playerSlots = playerSlots.map(slot =>
                slot.type === 'AI' && slot.difficulty === 'expert' ? { ...slot, difficulty: 'hard' } : slot
            );
        }

        // Mark initial load as complete - now we can save on changes
        isInitialLoad = false;
    });

    function handleNameSubmit({ name: submittedName }: { name: string }) {
        const name = submittedName.trim();
        savePlayerName(name);
        playerSlots = playerSlots.map(slot => (slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot));
        showNamePrompt = false;
    }

    // Get the next available slot index
    function getNextSlotIndex(): number {
        const maxSlotIndex = GALACTIC_CONSTANTS.MAX_PLAYERS - 1;
        const usedIndices = new Set(playerSlots.map(s => s.slotIndex));

        // Find the first available slot index
        for (let i = 0; i <= maxSlotIndex; i++) {
            if (!usedIndices.has(i)) {
                nextSlotIndex = i + 1; // Update counter for next time
                return i;
            }
        }

        // If all slots are taken, return max (shouldn't happen due to length check)
        return maxSlotIndex;
    }

    // Add a new open slot for human players to join
    function addOpenSlot() {
        if (playerSlots.length >= GALACTIC_CONSTANTS.MAX_PLAYERS) {
            return; // Max players reached
        }

        const slotIndex = getNextSlotIndex();
        playerSlots = [
            ...playerSlots,
            {
                slotIndex,
                type: 'Open'
            }
        ];
    }

    // Add a new AI player with space-themed name (same difficulty as last AI)
    function addAIPlayer() {
        if (playerSlots.length >= GALACTIC_CONSTANTS.MAX_PLAYERS) {
            return; // Max players reached
        }

        const lastAISlot = [...playerSlots].reverse().find(s => s.type === 'AI');
        const lastAIDifficulty: AiDifficulty = lastAISlot?.difficulty ?? 'easy';

        const slotIndex = getNextSlotIndex();
        playerSlots = [
            ...playerSlots,
            {
                slotIndex,
                type: 'AI',
                name: getPlayerDefaultName(slotIndex),
                difficulty: lastAIDifficulty
            }
        ];
    }

    // Update difficulty for an AI slot
    function updateDifficulty(slotIndex: number, difficulty: AiDifficulty) {
        const next = difficulty === 'expert' && !allowExpertDifficulty ? 'hard' : difficulty;
        playerSlots = playerSlots.map(slot => (slot.slotIndex === slotIndex ? { ...slot, difficulty: next } : slot));
    }

    // Remove a player slot (cannot remove creator at index 0)
    function removeSlot(slotIndex: number) {
        const slotToRemove = playerSlots.find(s => s.slotIndex === slotIndex);
        if (!slotToRemove || slotToRemove.slotIndex === 0) {
            return; // Cannot remove creator slot
        }

        playerSlots = playerSlots.filter(s => s.slotIndex !== slotIndex);
    }

    function handleCreateGame() {
        if (playerSlots.length < 2) {
            alert('At least 2 players are required');
            return;
        }

        const settings: GameSettings = {
            neutralPlanetCount,
            armadaSpeed,
            gameDuration,
            stateBroadcastInterval: GALACTIC_CONSTANTS.DEFAULT_STATE_BROADCAST_INTERVAL_MS,
            neutralShipsMin,
            neutralShipsMultiplierMax,
            productionRate
        };

        dispatch('gameCreated', {
            playerSlots,
            settings
        });
    }

    function handleBackHome() {
        dispatch('backHome');
    }

    // Save configuration whenever slider values change (but not during initial load)
    $effect(() => {
        if (
            !isInitialLoad &&
            neutralPlanetCount !== undefined &&
            gameDuration !== undefined &&
            armadaSpeed !== undefined &&
            productionRate !== undefined &&
            neutralShipsMin !== undefined &&
            neutralShipsMultiplierMax !== undefined
        ) {
            saveConfiguration();
        }
    });

    function saveConfiguration() {
        const config = {
            neutralPlanetCount,
            gameDuration,
            armadaSpeed,
            productionRate,
            neutralShipsMin,
            neutralShipsMultiplierMax,
            playerSlots: playerSlots.length > 0 ? playerSlots : undefined
        };
        saveGameConfiguration(config);
    }

    function resetToDefaults() {
        neutralPlanetCount = defaultSettings.neutralPlanetCount;
        gameDuration = defaultSettings.gameDuration;
        armadaSpeed = defaultSettings.armadaSpeed;
        productionRate = defaultSettings.productionRate;
        neutralShipsMin = defaultSettings.neutralShipsMin;
        neutralShipsMultiplierMax = defaultSettings.neutralShipsMultiplierMax;
        // Configuration will be saved automatically via reactive statement
    }

    const canAddMorePlayers = $derived(playerSlots.length < GALACTIC_CONSTANTS.MAX_PLAYERS);
</script>

<div class="config-overlay">
    <div class="config-container">
        {#if showNamePrompt}
            <header>
                <h1>🌌 New Game</h1>
            </header>
            <div class="content name-prompt-content">
                <p class="name-prompt-message">Enter your name to configure a new game.</p>
                <NameInput
                    title="Your Name"
                    placeholder="Your name"
                    buttonText="Continue"
                    onsubmit={handleNameSubmit}
                />
            </div>
            <footer>
                <button class="back-btn" onclick={handleBackHome} type="button"> Home </button>
            </footer>
        {:else}
            <header>
                <h1>🌌 New Game</h1>
            </header>

            <div class="content">
                <GalaxySettingsPanel
                    bind:neutralPlanetCount
                    bind:gameDuration
                    bind:armadaSpeed
                    bind:productionRate
                    bind:neutralShipsMin
                    bind:neutralShipsMultiplierMax
                    playerCount={playerSlots.length}
                />

                <PlayerSlotsManager
                    bind:playerSlots
                    {canAddMorePlayers}
                    {allowExpertDifficulty}
                    onAddOpenSlot={addOpenSlot}
                    onAddAIPlayer={addAIPlayer}
                    onRemoveSlot={removeSlot}
                    onUpdateDifficulty={updateDifficulty}
                />

                {#if !allowExpertDifficulty}
                    <p class="registered-perk-hint">
                        Sign in for a free account to unlock <strong>Expert</strong> AI difficulty.
                    </p>
                {/if}

                <section class="audio-section">
                    <h2>Audio</h2>
                    <div class="audio-controls">
                        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
                        {#if import.meta.env.DEV}
                            <button
                                class="test-sounds-btn"
                                onclick={() => (showSoundTestModal = true)}
                                title="Test all game sounds"
                            >
                                🎵 Test Sounds
                            </button>
                        {/if}
                    </div>
                </section>
            </div>

            <footer>
                <button class="back-btn" onclick={handleBackHome} type="button"> Home </button>
                <div class="footer-right">
                    <button
                        class="reset-btn"
                        onclick={resetToDefaults}
                        title="Reset all settings to defaults"
                        type="button"
                    >
                        Reset
                    </button>
                    <button
                        class="create-btn"
                        onclick={handleCreateGame}
                        disabled={playerSlots.length < 2}
                        type="button"
                    >
                        Create Game
                    </button>
                </div>
            </footer>
        {/if}
    </div>
</div>

{#if import.meta.env.DEV && showSoundTestModal}
    <SoundTestModal
        isOpen={showSoundTestModal}
        onclose={() => (showSoundTestModal = false)}
        {soundList}
        onPlaySound={handlePlaySound}
    />
{/if}

<style>
    .config-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        padding: 0.5rem;
    }

    .config-container {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 0.75em;
        width: 100%;
        max-width: 720px;
        max-height: 90dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        color: #e5e7eb;
        font-size: clamp(0.6875rem, 2.2dvh, 1rem);
    }

    header {
        flex-shrink: 0;
        text-align: center;
        padding: 0.6em 1em;
        border-bottom: 1px solid #374151;
    }

    h1 {
        margin: 0;
        font-size: 1.35em;
        color: #a78bfa;
    }

    h2 {
        margin: 0 0 0.5em;
        font-size: 0.9em;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .content {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 0.75em 1em;
    }

    .name-prompt-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75em;
    }

    .name-prompt-message {
        margin: 0;
        color: #9ca3af;
        text-align: center;
    }

    footer {
        flex-shrink: 0;
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.5em 1em;
        border-top: 1px solid #374151;
    }

    .back-btn {
        padding: 0.5em 1.25em;
        background: #374151;
        border: none;
        border-radius: 0.5em;
        color: #e5e7eb;
        font-size: 1em;
        cursor: pointer;
    }

    .back-btn:hover {
        background: #4b5563;
    }

    .footer-right {
        display: flex;
        gap: 0.75em;
        align-items: center;
    }

    .reset-btn {
        padding: 0.5em 1em;
        background: #4b5563;
        border: 1px solid #6b7280;
        border-radius: 0.5em;
        color: #e5e7eb;
        font-size: 0.9em;
        cursor: pointer;
        transition: all 0.2s;
    }

    .reset-btn:hover {
        background: #6b7280;
        border-color: #9ca3af;
    }

    .create-btn {
        padding: 0.5em 1.25em;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 0.5em;
        color: white;
        font-weight: 600;
        font-size: 0.95em;
        cursor: pointer;
    }

    .create-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }

    .create-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .audio-section {
        margin-top: 0.5em;
        padding-top: 0.5em;
        border-top: 1px solid #374151;
    }

    .audio-controls {
        display: flex;
        align-items: center;
        gap: 0.75em;
    }

    .test-sounds-btn {
        padding: 0.5em 1em;
        background: rgba(168, 85, 247, 0.15);
        border: 1px solid #7c3aed;
        border-radius: 0.5em;
        color: #c4b5fd;
        font-size: 0.9em;
        cursor: pointer;
        transition: all 0.2s;
    }

    .test-sounds-btn:hover {
        background: rgba(168, 85, 247, 0.25);
        border-color: #a855f7;
        color: #e9d5ff;
    }

    .registered-perk-hint {
        margin: 0.5em 0 0;
        font-size: 0.85em;
        color: #a8a29e;
        text-align: center;
    }

    .registered-perk-hint strong {
        color: #c4b5fd;
    }
</style>
