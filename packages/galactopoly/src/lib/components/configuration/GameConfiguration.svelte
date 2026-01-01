<script lang="ts">
    import { Button, Panel, Section, AudioButton, SoundTestModal } from 'shared-ui';
    import { createEventDispatcher, onMount } from 'svelte';
    import { NameInput } from 'shared-ui';
    import type { PlayerSlot, GameSettings } from '$lib/game/entities/gameTypes';
    import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
    import { audioSystem, SOUNDS, SOUND_ICONS } from '$lib/client/audio';

    const dispatch = createEventDispatcher();

    let playerName = '';
    let showNameInput = true;
    let playerSlots: PlayerSlot[] = [];
    let showSoundTestModal = false;

    onMount(() => {
        const storedName = loadPlayerName();
        if (storedName && storedName.trim()) {
            playerName = storedName.trim();
            showNameInput = false;
            initializeSlots();
        }
    });
    let settings: GameSettings = {
        planetsCostMultiple: GALACTOPOLY_CONSTANTS.DEFAULT_PLANETS_COST_MULTIPLE,
        fixedLotteryPayout: GALACTOPOLY_CONSTANTS.DEFAULT_FIXED_LOTTERY_PAYOUT,
        lotteryIncludesFees: GALACTOPOLY_CONSTANTS.DEFAULT_LOTTERY_INCLUDES_FEES,
        hyperwarpPassingAmount: GALACTOPOLY_CONSTANTS.DEFAULT_HYPERWARP_PASSING_AMOUNT,
        randomPropertyDistribution: false
    };

    $: activePlayerCount = playerSlots.filter(s => s.type === 'Set' || s.type === 'AI' || s.type === 'Open').length;
    $: canCreateGame = activePlayerCount >= GALACTOPOLY_CONSTANTS.MIN_PLAYERS && playerName.trim().length > 0;

    function handleNameSubmitted(event: CustomEvent<{ name: string }>) {
        playerName = event.detail.name;
        savePlayerName(playerName);
        showNameInput = false;
        initializeSlots();
    }

    function initializeSlots() {
        // Start with creator and one AI
        playerSlots = [
            {
                slotIndex: 0,
                type: 'Set',
                name: playerName,
                defaultName: playerName
            },
            {
                slotIndex: 1,
                type: 'AI',
                name: 'AI Player',
                defaultName: 'AI Player',
                difficulty: 'easy'
            }
        ];
    }

    function addAIPlayer() {
        if (playerSlots.length >= GALACTOPOLY_CONSTANTS.MAX_PLAYERS) return;
        const slotIndex = playerSlots.length;
        playerSlots = [...playerSlots, {
            slotIndex,
            type: 'AI',
            name: `AI Player ${slotIndex}`,
            defaultName: `AI Player ${slotIndex}`,
            difficulty: 'easy'
        }];
    }

    function addOpenSlot() {
        if (playerSlots.length >= GALACTOPOLY_CONSTANTS.MAX_PLAYERS) return;
        const slotIndex = playerSlots.length;
        playerSlots = [...playerSlots, {
            slotIndex,
            type: 'Open'
        }];
    }

    function removeSlot(slotIndex: number) {
        if (slotIndex === 0) return; // Can't remove creator
        playerSlots = playerSlots.filter(s => s.slotIndex !== slotIndex);
    }

    function createGame() {
        if (!canCreateGame) return;

        dispatch('gameCreated', {
            playerSlots,
            settings
        });
    }

    function close() {
        dispatch('close');
    }

    // Convert SNAKE_CASE to Title Case
    function formatSoundName(key: string): string {
        return key
            .split('_')
            .map(word => word.charAt(0) + word.slice(1).toLowerCase())
            .join(' ');
    }

    // Generate sound list from SOUNDS constant
    $: soundList = Object.keys(SOUNDS).map(key => ({
        key,
        name: formatSoundName(key),
        icon: SOUND_ICONS[key] || '🔊'
    }));

    async function handlePlaySound(soundKey: string) {
        const soundType = SOUNDS[soundKey as keyof typeof SOUNDS];
        await audioSystem.playSound(soundType);
    }
</script>

{#if showNameInput}
    <div class="name-input-container">
        <NameInput initialName={playerName} on:submit={handleNameSubmitted} />
    </div>
{:else}
    <div class="config-overlay">
        <Panel variant="dark" customClass="config-panel">
            <Section title="Game Configuration" borderBottom={true}>
                <div class="settings-section">
                    <h3>Players ({activePlayerCount}/{GALACTOPOLY_CONSTANTS.MAX_PLAYERS})</h3>
                    <div class="player-slots">
                        {#each playerSlots as slot, index (index)}
                            <div class="player-card" class:current={slot.slotIndex === 0}>
                                <div class="slot-info">
                                    <span class="slot-name">
                                        <span class="slot-icon">
                                            {#if slot.type === 'Set'}
                                                👤
                                            {:else if slot.type === 'AI'}
                                                🤖
                                            {:else}
                                                🔓
                                            {/if}
                                        </span>
                                        {#if slot.type === 'Set'}
                                            {slot.name || slot.defaultName || 'Player'}
                                        {:else if slot.type === 'AI'}
                                            {slot.name || slot.defaultName || 'AI Player'}
                                        {:else if slot.type === 'Open'}
                                            <span class="open-text">Open</span>
                                        {/if}
                                    </span>
                                </div>
                                {#if slot.slotIndex !== 0}
                                    <button
                                        class="remove-btn"
                                        on:click={() => removeSlot(slot.slotIndex)}
                                        title="Remove player"
                                    >
                                        ×
                                    </button>
                                {/if}
                            </div>
                        {/each}
                    </div>
                    <div class="slot-actions">
                        {#if activePlayerCount < GALACTOPOLY_CONSTANTS.MAX_PLAYERS}
                            <Button variant="secondary" size="sm" onclick={addAIPlayer} title="Add a computer-controlled player">Add AI</Button>
                            <Button variant="secondary" size="sm" onclick={addOpenSlot} title="Add an open slot that other players can join">Add Open Slot</Button>
                        {/if}
                    </div>
                </div>

                <div class="settings-section">
                    <h3>Game Settings</h3>
                    <div class="audio-section">
                        <h4>Audio</h4>
                        <div class="audio-controls">
                            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
                            {#if import.meta.env.DEV}
                                <Button 
                                    variant="secondary" 
                                    size="sm" 
                                    onclick={() => showSoundTestModal = true}
                                    title="Test all game sounds"
                                >
                                    🎵 Test Sounds
                                </Button>
                            {/if}
                        </div>
                    </div>
                    <label title="Multiplies the cost of all properties. Lower values make properties cheaper, higher values make them more expensive.">
                        Planets Cost Multiple: {settings.planetsCostMultiple}x
                        <input
                            type="range"
                            min={GALACTOPOLY_CONSTANTS.PLANETS_COST_MULTIPLE_MIN}
                            max={GALACTOPOLY_CONSTANTS.PLANETS_COST_MULTIPLE_MAX}
                            step={GALACTOPOLY_CONSTANTS.PLANETS_COST_MULTIPLE_STEP}
                            bind:value={settings.planetsCostMultiple}
                        />
                    </label>
                    <label title="The fixed amount of credits awarded when landing on the Lottery space. Higher values make the lottery more rewarding.">
                        Fixed Lottery Payout: {settings.fixedLotteryPayout}
                        <input
                            type="range"
                            min={GALACTOPOLY_CONSTANTS.FIXED_LOTTERY_PAYOUT_MIN}
                            max={GALACTOPOLY_CONSTANTS.FIXED_LOTTERY_PAYOUT_MAX}
                            bind:value={settings.fixedLotteryPayout}
                        />
                    </label>
                    <label title="If enabled, the lottery payout includes all fees collected from players (taxes, rent, etc.). If disabled, the lottery pays a fixed amount regardless of fees.">
                        <input type="checkbox" bind:checked={settings.lotteryIncludesFees} />
                        Lottery Includes Fees
                    </label>
                    <label title="If enabled, all properties are randomly distributed evenly among players at the start of the game. If disabled, properties start unowned and must be purchased normally.">
                        <input type="checkbox" bind:checked={settings.randomPropertyDistribution} />
                        Random Property Distribution
                    </label>
                    <label title="The amount of credits awarded each time a player passes or lands on the Hyperwarp (Go) space. Higher values provide more income per lap around the board.">
                        Hyperwarp Passing Amount: {settings.hyperwarpPassingAmount}
                        <input
                            type="range"
                            min={GALACTOPOLY_CONSTANTS.HYPERWARP_PASSING_AMOUNT_MIN}
                            max={GALACTOPOLY_CONSTANTS.HYPERWARP_PASSING_AMOUNT_MAX}
                            bind:value={settings.hyperwarpPassingAmount}
                        />
                    </label>
                </div>
            </Section>

            <Section title="" borderBottom={false}>
                <div class="actions">
                    <Button variant="primary" size="lg" onclick={createGame} disabled={!canCreateGame}>
                        Create Game
                    </Button>
                    <Button variant="ghost" size="lg" onclick={close}>Cancel</Button>
                </div>
            </Section>
        </Panel>
    </div>
{/if}

{#if import.meta.env.DEV && showSoundTestModal}
    <SoundTestModal 
        isOpen={showSoundTestModal} 
        onclose={() => showSoundTestModal = false}
        {soundList}
        onPlaySound={handlePlaySound}
    />
{/if}

<style>
    .config-overlay {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2rem;
    }

    :global(.config-panel) {
        max-width: 600px;
        width: 100%;
    }

    .settings-section {
        margin-bottom: 2rem;
    }

    .player-slots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin: 1rem 0;
    }

    .player-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.75rem;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        transition: all 0.2s;
        min-width: 120px;
    }

    .player-card.current {
        border-color: #a855f7;
        background: rgba(168, 85, 247, 0.1);
    }

    .slot-info {
        flex: 1;
        min-width: 0;
    }

    .slot-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-size: 0.9rem;
    }

    .slot-icon {
        font-size: 1rem;
        flex-shrink: 0;
    }

    .open-text {
        color: #9ca3af;
    }

    .remove-btn {
        position: absolute;
        top: -6px;
        right: -6px;
        width: 20px;
        height: 20px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #374151;
        border: 1px solid #4b5563;
        border-radius: 50%;
        color: #9ca3af;
        font-size: 1rem;
        line-height: 1;
        cursor: pointer;
        transition: all 0.2s;
        opacity: 0;
        padding: 0;
    }

    .player-card:hover .remove-btn {
        opacity: 1;
    }

    .remove-btn:hover {
        background: #ef4444;
        border-color: #ef4444;
        color: white;
    }

    .slot-actions {
        display: flex;
        gap: 0.5rem;
    }

    .actions {
        display: flex;
        gap: 1rem;
        justify-content: center;
    }

    label {
        display: block;
        margin: 1rem 0;
    }

    input[type="range"] {
        width: 100%;
    }

    .audio-section {
        margin: 1rem 0;
        padding: 1rem;
        background: rgba(55, 65, 81, 0.3);
        border-radius: 0.25rem;
    }

    .audio-section h4 {
        margin: 0 0 0.5rem 0;
        font-size: 1rem;
    }

    .audio-controls {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
</style>

