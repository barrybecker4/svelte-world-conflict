<script lang="ts">
    import { onMount } from 'svelte';
    import type { PlayerSlot, AiDifficulty, GameConfiguration, PlayerSetup } from '$lib/game/types';
    import { 
        DEFAULT_MAX_PLAYERS_LIMIT,
        DEFAULT_AI_DIFFICULTY,
        DEFAULT_BASE_TIME_RATE,
        DEFAULT_INITIAL_ASSET_PRICES,
        DEFAULT_BLACK_SWAN_MULTIPLIER,
        DEFAULT_WEALTH_WEIGHT,
        DEFAULT_HUMANITY_WEIGHT,
        STARTING_TIERS
    } from '$lib/game/constants';
    import type { Industry, Location, StartingTier } from '$lib/game/types';

    interface Props {
        onclose?: () => void;
        ongameCreated?: (event: { playerSlots: PlayerSlot[]; config: GameConfiguration; playerSetup: PlayerSetup }) => void;
    }

    let { onclose, ongameCreated }: Props = $props();

    // Player info
    let companyName = $state('');
    let selectedIndustry: Industry = $state('ai_ml');
    let selectedLocation: Location = $state('san_francisco');
    let selectedTier: StartingTier = $state('seed');

    // Game settings
    let gameName = $state('');
    let baseTimeRate = $state(DEFAULT_BASE_TIME_RATE);

    // Player slots
    let playerSlots: PlayerSlot[] = $state([]);
    let nextSlotIndex = 0;

    // Initialize slots on mount
    onMount(() => {
        const storedName = typeof window !== 'undefined' ? localStorage.getItem('its_player_name') : null;
        companyName = storedName || 'My Company';
        
        // Creator slot (index 0)
        playerSlots = [
            {
                slotIndex: 0,
                type: 'Set',
                name: companyName,
            }
        ];
        nextSlotIndex = 1;
    });

    function getNextSlotIndex(): number {
        const index = nextSlotIndex;
        nextSlotIndex++;
        return index;
    }

    function getDefaultPlayerName(slotIndex: number): string {
        const defaultNames = ['Nova', 'Nebula', 'Aurora', 'Solaris', 'Cosmos', 'Pulsar', 'Quasar', 'Comet', 'Vortex', 'Stellar'];
        return defaultNames[slotIndex] || `Player ${slotIndex + 1}`;
    }

    function addOpenSlot() {
        if (playerSlots.length >= 20) {
            return;
        }
        const slotIndex = getNextSlotIndex();
        playerSlots = [...playerSlots, {
            slotIndex,
            type: 'Open',
        }];
    }

    function addAIPlayer() {
        if (playerSlots.length >= 20) {
            return;
        }
        const slotIndex = getNextSlotIndex();
        playerSlots = [...playerSlots, {
            slotIndex,
            type: 'AI',
            name: getDefaultPlayerName(slotIndex),
            difficulty: DEFAULT_AI_DIFFICULTY,
        }];
    }

    function updateDifficulty(slotIndex: number, difficulty: AiDifficulty) {
        playerSlots = playerSlots.map(slot => 
            slot.slotIndex === slotIndex 
                ? { ...slot, difficulty }
                : slot
        );
    }

    function removeSlot(slotIndex: number) {
        if (slotIndex === 0) {
            return; // Cannot remove creator slot
        }
        playerSlots = playerSlots.filter(s => s.slotIndex !== slotIndex);
    }

    function handleCreateGame() {
        if (!companyName.trim()) {
            alert('Please enter a company name');
            return;
        }

        if (!gameName.trim()) {
            alert('Please enter a game name');
            return;
        }

        if (playerSlots.length < 2) {
            alert('At least 2 players are required');
            return;
        }

        const tierConfig = STARTING_TIERS[selectedTier];
        const config: GameConfiguration = {
            gameName: gameName.trim(),
            maxPlayers: playerSlots.length,
            aiPlayerCount: playerSlots.filter(s => s.type === 'AI').length,
            aiDifficulty: DEFAULT_AI_DIFFICULTY,
            startDate: new Date(),
            endCondition: { type: 'any' },
            baseTimeRate,
            startingTier: selectedTier,
            startingCapitalRange: tierConfig.capitalRange,
            startingEmployeeRange: tierConfig.employeeRange,
            initialAssetPrices: {
                stockIndex: DEFAULT_INITIAL_ASSET_PRICES.stockIndex,
                bondIndex: DEFAULT_INITIAL_ASSET_PRICES.bondIndex,
                goldPerOz: DEFAULT_INITIAL_ASSET_PRICES.goldPerOz,
                bitcoinPrice: DEFAULT_INITIAL_ASSET_PRICES.bitcoinPrice,
                realEstateIndex: DEFAULT_INITIAL_ASSET_PRICES.realEstateIndex,
            },
            blackSwanMultiplier: DEFAULT_BLACK_SWAN_MULTIPLIER,
            wealthWeight: DEFAULT_WEALTH_WEIGHT,
            humanityWeight: DEFAULT_HUMANITY_WEIGHT,
        };

        const playerSetup: PlayerSetup = {
            companyName: companyName.trim(),
            industry: selectedIndustry,
            location: selectedLocation,
            startingTier: selectedTier,
        };

        // Update creator slot name
        const updatedSlots = playerSlots.map(slot => 
            slot.slotIndex === 0 
                ? { ...slot, name: companyName.trim() }
                : slot
        );

        ongameCreated?.({
            playerSlots: updatedSlots,
            config,
            playerSetup,
        });
    }

    function handleClose() {
        onclose?.();
    }

    const canAddMorePlayers = $derived(playerSlots.length < 20);
    const industries = Object.entries({
        ai_ml: { name: 'AI & Machine Learning' },
        robotics: { name: 'Robotics & Automation' },
        biotech: { name: 'Biotechnology' },
        energy: { name: 'Energy' },
        finance: { name: 'Financial Services' },
        semiconductors: { name: 'Semiconductors' },
        consumer_tech: { name: 'Consumer Technology' },
        defense: { name: 'Defense & Aerospace' },
    }).map(([key, value]) => ({ key: key as Industry, name: value.name }));

    const locations = Object.entries({
        san_francisco: { name: 'San Francisco' },
        austin: { name: 'Austin' },
        new_york: { name: 'New York' },
        shenzhen: { name: 'Shenzhen' },
        london: { name: 'London' },
        singapore: { name: 'Singapore' },
        berlin: { name: 'Berlin' },
        dubai: { name: 'Dubai' },
    }).map(([key, value]) => ({ key: key as Location, name: value.name }));
</script>

<div class="config-overlay">
    <div class="config-container">
        <header>
            <h1>🚀 New Game</h1>
            <p class="subtitle">Configure your game</p>
        </header>

        <div class="content">
            <!-- Player Setup -->
            <section class="player-setup-section">
                <h2>Your Company</h2>
                <div class="form-group">
                    <label for="companyName">Company Name</label>
                    <input
                        id="companyName"
                        type="text"
                        bind:value={companyName}
                        placeholder="Enter company name"
                        class="input"
                        required
                    />
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label for="industry">Industry</label>
                        <select id="industry" bind:value={selectedIndustry} class="select">
                            {#each industries as { key, name }}
                                <option value={key}>{name}</option>
                            {/each}
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="location">Location</label>
                        <select id="location" bind:value={selectedLocation} class="select">
                            {#each locations as { key, name }}
                                <option value={key}>{name}</option>
                            {/each}
                        </select>
                    </div>
                </div>
                <div class="form-group">
                    <label for="tier">Starting Tier</label>
                    <select id="tier" bind:value={selectedTier} class="select">
                        <option value="seed">Seed ($1M-$5M, 10-50 employees)</option>
                        <option value="seriesA">Series A ($5M-$20M, 50-200 employees)</option>
                        <option value="established">Established ($20M-$100M, 200-1000 employees)</option>
                    </select>
                </div>
            </section>

            <!-- Game Settings -->
            <section class="game-settings-section">
                <h2>Game Settings</h2>
                <div class="form-group">
                    <label for="gameName">Game Name</label>
                    <input
                        id="gameName"
                        type="text"
                        bind:value={gameName}
                        placeholder="Enter game name"
                        class="input"
                        required
                    />
                </div>
                <div class="form-group">
                    <label for="baseTimeRate">Time Rate (game-days per second)</label>
                    <input
                        id="baseTimeRate"
                        type="number"
                        bind:value={baseTimeRate}
                        min="1"
                        max="10"
                        class="input"
                    />
                </div>
            </section>

            <!-- Player Slots -->
            <section class="players-section">
                <h2>Players ({playerSlots.length})</h2>
                
                <div class="add-player-buttons">
                    <button
                        class="add-btn add-open"
                        onclick={addOpenSlot}
                        disabled={!canAddMorePlayers}
                        title="Add an open slot that other players can join"
                    >
                        <span class="add-icon">+</span>
                        Add Open Slot
                    </button>
                    <button
                        class="add-btn add-ai"
                        onclick={addAIPlayer}
                        disabled={!canAddMorePlayers}
                        title="Add a computer-controlled player"
                    >
                        <span class="add-icon">+</span>
                        Add AI Player
                    </button>
                </div>

                <div class="player-grid">
                    {#each playerSlots as slot (slot.slotIndex)}
                        <div
                            class="player-slot"
                            class:filled={slot.type === 'Set' || slot.type === 'AI'}
                            class:open={slot.type === 'Open'}
                            class:current={slot.slotIndex === 0}
                        >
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
                                        {slot.name || `Player ${slot.slotIndex + 1}`}
                                    {:else if slot.type === 'AI'}
                                        {slot.name || `AI ${slot.slotIndex + 1}`}
                                    {:else if slot.type === 'Open'}
                                        <span class="open-text">&lt;Open&gt;</span>
                                    {/if}
                                </span>
                                
                                {#if slot.type === 'AI'}
                                    <select
                                        class="difficulty-select"
                                        value={slot.difficulty || 'medium'}
                                        onchange={(e) => updateDifficulty(slot.slotIndex, e.currentTarget.value as AiDifficulty)}
                                        onclick={(e) => e.stopPropagation()}
                                    >
                                        <option value="easy">Easy</option>
                                        <option value="medium">Medium</option>
                                        <option value="hard">Hard</option>
                                    </select>
                                {/if}
                            </div>
                            
                            {#if slot.slotIndex === 0}
                                <span class="you-badge">YOU</span>
                            {/if}
                            
                            {#if slot.slotIndex !== 0}
                                <button
                                    class="remove-btn"
                                    onclick={() => removeSlot(slot.slotIndex)}
                                    title="Remove player"
                                >
                                    ×
                                </button>
                            {/if}
                        </div>
                    {/each}
                </div>

                {#if !canAddMorePlayers}
                    <p class="hint">Maximum 20 players reached</p>
                {/if}
            </section>
        </div>

        <footer>
            <button class="back-btn" onclick={handleClose}>
                Back
            </button>
            <button 
                class="create-btn" 
                onclick={handleCreateGame}
                disabled={playerSlots.length < 2 || !companyName.trim() || !gameName.trim()}
            >
                Create Game 🚀
            </button>
        </footer>
    </div>
</div>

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
        padding: 1rem;
    }

    .config-container {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        width: 100%;
        max-width: 700px;
        max-height: 90vh;
        overflow-y: auto;
        color: #e5e7eb;
    }

    header {
        text-align: center;
        padding: 1.5rem;
        border-bottom: 1px solid #374151;
    }

    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: #a78bfa;
    }

    h2 {
        margin: 0 0 1rem;
        font-size: 1rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .subtitle {
        margin: 0.5rem 0 0;
        color: #9ca3af;
    }

    .content {
        padding: 1.5rem;
    }

    section {
        margin-bottom: 2rem;
    }

    .form-group {
        margin-bottom: 1rem;
    }

    .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1rem;
    }

    label {
        display: block;
        margin-bottom: 0.5rem;
        font-size: 0.9rem;
        color: #9ca3af;
    }

    .input, .select {
        width: 100%;
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        font-size: 1rem;
    }

    .input:focus, .select:focus {
        outline: none;
        border-color: #a855f7;
    }

    .add-player-buttons {
        display: flex;
        gap: 0.75rem;
        margin-bottom: 1rem;
    }

    .add-btn {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        padding: 0.75rem 1rem;
        background: rgba(255, 255, 255, 0.03);
        border: 2px dashed #4b5563;
        border-radius: 8px;
        color: #9ca3af;
        font-size: 0.9rem;
        cursor: pointer;
        transition: all 0.2s;
    }

    .add-btn:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.08);
        color: #e5e7eb;
    }

    .add-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .add-btn.add-open:hover:not(:disabled) {
        border-color: #3b82f6;
        color: #60a5fa;
    }

    .add-btn.add-ai:hover:not(:disabled) {
        border-color: #a855f7;
        color: #c084fc;
    }

    .add-icon {
        font-size: 1.25rem;
        font-weight: bold;
        line-height: 1;
    }

    .player-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 0.75rem;
        margin-bottom: 1rem;
    }

    .player-slot {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        transition: all 0.2s;
    }

    .player-slot.filled {
        border-color: #4c1d95;
    }

    .player-slot.current {
        border-color: #a855f7;
        background: rgba(168, 85, 247, 0.1);
    }

    .player-slot.open {
        border-style: dashed;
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
    }

    .slot-icon {
        font-size: 1rem;
        flex-shrink: 0;
    }

    .open-text {
        color: #9ca3af;
    }

    .difficulty-select {
        margin-top: 0.5rem;
        padding: 0.25rem 0.5rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 4px;
        color: #e5e7eb;
        font-size: 0.75rem;
        cursor: pointer;
        width: 100%;
    }

    .difficulty-select:hover {
        border-color: #6b7280;
    }

    .difficulty-select:focus {
        outline: none;
        border-color: #a855f7;
    }

    .you-badge {
        position: absolute;
        top: -8px;
        right: 8px;
        background: #a855f7;
        color: white;
        padding: 0.125rem 0.5rem;
        border-radius: 4px;
        font-size: 0.7rem;
        font-weight: bold;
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
    }

    .player-slot:hover .remove-btn {
        opacity: 1;
    }

    .remove-btn:hover {
        background: #ef4444;
        border-color: #ef4444;
        color: white;
    }

    .hint {
        font-size: 0.85rem;
        color: #9ca3af;
        text-align: center;
        margin: 0;
    }

    footer {
        display: flex;
        justify-content: space-between;
        padding: 1.5rem;
        border-top: 1px solid #374151;
    }

    .back-btn {
        padding: 0.75rem 2rem;
        background: #374151;
        border: none;
        border-radius: 8px;
        color: #e5e7eb;
        cursor: pointer;
    }

    .back-btn:hover {
        background: #4b5563;
    }

    .create-btn {
        padding: 0.75rem 2rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        font-size: 1rem;
        cursor: pointer;
    }

    .create-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }

    .create-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    @media (max-width: 640px) {
        .player-grid {
            grid-template-columns: repeat(2, 1fr);
        }
        .form-row {
            grid-template-columns: 1fr;
        }
    }
</style>
