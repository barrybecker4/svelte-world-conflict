<script lang="ts">
    import { onMount } from 'svelte';
    import type { PlayerSlot, AiDifficulty, GameConfiguration, PlayerSetup } from '$lib/game/types';
    import { 
        DEFAULT_AI_DIFFICULTY,
        DEFAULT_BASE_TIME_RATE,
        DEFAULT_INITIAL_ASSET_PRICES,
        DEFAULT_BLACK_SWAN_MULTIPLIER,
        DEFAULT_WEALTH_WEIGHT,
        DEFAULT_HUMANITY_WEIGHT,
        STARTING_TIERS
    } from '$lib/game/constants';
    import type { Industry, Location, StartingTier } from '$lib/game/types';
    import PlayerSetupForm from './PlayerSetupForm.svelte';
    import GameSettingsForm from './GameSettingsForm.svelte';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';

    interface Props {
        onclose?: () => void;
        onhowToPlay?: () => void;
        ongameCreated?: (event: { playerSlots: PlayerSlot[]; config: GameConfiguration; playerSetup: PlayerSetup }) => void;
    }

    let { onclose, onhowToPlay, ongameCreated }: Props = $props();

    // Player info
    let companyName = $state('');
    let selectedIndustry: Industry = $state('ai_ml');
    let selectedLocation: Location = $state('san_francisco');
    let selectedTier: StartingTier = $state('seed');

    // Game settings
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

        if (playerSlots.length < 2) {
            alert('At least 2 players are required');
            return;
        }

        const tierConfig = STARTING_TIERS[selectedTier];
        const config: GameConfiguration = {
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

    function handleHowToPlay() {
        onhowToPlay?.();
    }
</script>

<div class="config-overlay">
    <div class="config-container">
        <header>
            <h1>New Game</h1>
            <p class="subtitle">Configure your game</p>
        </header>

        <div class="content">
            <PlayerSetupForm
                {companyName}
                {selectedIndustry}
                {selectedLocation}
                {selectedTier}
                onCompanyNameChange={(name) => companyName = name}
                onIndustryChange={(industry) => selectedIndustry = industry}
                onLocationChange={(location) => selectedLocation = location}
                onTierChange={(tier) => selectedTier = tier}
            />

            <GameSettingsForm
                {baseTimeRate}
                onBaseTimeRateChange={(rate) => baseTimeRate = rate}
            />

            <PlayerSlotsManager
                {playerSlots}
                onAddOpenSlot={addOpenSlot}
                onAddAIPlayer={addAIPlayer}
                onUpdateDifficulty={updateDifficulty}
                onRemoveSlot={removeSlot}
            />
        </div>

        <footer>
            <button class="back-btn" onclick={handleClose}>
                Back
            </button>
            <button class="howto-btn" onclick={handleHowToPlay}>
                How to play
            </button>
            <button 
                class="create-btn" 
                onclick={handleCreateGame}
                disabled={playerSlots.length < 2 || !companyName.trim()}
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

    .subtitle {
        margin: 0.5rem 0 0;
        color: #9ca3af;
    }

    .content {
        padding: 1.5rem;
    }

    footer {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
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

    .howto-btn {
        padding: 0.75rem 1.5rem;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(167, 139, 250, 0.35);
        border-radius: 8px;
        color: #e5e7eb;
        cursor: pointer;
        white-space: nowrap;
    }

    .howto-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(167, 139, 250, 0.55);
    }
</style>
