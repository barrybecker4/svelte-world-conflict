<script lang="ts">
    import { onMount } from 'svelte';
    import type {
        PlayerSlot,
        AiCompanyPreset,
        AiDifficulty,
        AiStance,
        GameConfiguration,
        PlayerSetup
    } from '$lib/game/types';
    import type { PolicyScenarioId } from '$lib/game/types/policy';
    import {
        DEFAULT_AI_DIFFICULTY,
        AI_COMPANY_PRESET_STANCES,
        DEFAULT_AI_STANCE,
        DEFAULT_BASE_TIME_RATE,
        DEFAULT_MAX_TIME_RATE,
        DEFAULT_END_YEAR,
        DEFAULT_INITIAL_ASSET_PRICES,
        DEFAULT_BLACK_SWAN_MULTIPLIER,
        DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K,
        DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
        DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION,
        DEFAULT_INFLATION_VOLATILITY_MULTIPLIER,
        DEFAULT_NEGATIVE_OUTCOME_BIAS,
        DEFAULT_WEALTH_WEIGHT,
        DEFAULT_HUMANITY_WEIGHT,
        DEFAULT_MIN_PLAYERS,
        MAX_CONFIGURATION_PLAYER_SLOTS,
        POLICY_VOTE_TIMEOUT_MS,
        STARTING_TIERS
    } from '$lib/game/constants';
    import { getDefaultPlayerName } from '$lib/game/constants/playerDefaults';
    import type { Industry, Location, StartingTier } from '$lib/game/types';
    import { getUniquePresetCompanyName } from './aiTypeSelection';
    import { PRESET_AI_COMPETITION } from './presetAiCompetition';
    import {
        applyScenarioPreset,
        SCENARIO_OPTIONS,
        type HumanPlayerCount,
        type ScenarioId
    } from './scenarioPresets';
    import PlayerSetupForm from './PlayerSetupForm.svelte';
    import GameSettingsForm from './GameSettingsForm.svelte';
    import ScenarioMutatorsForm from './ScenarioMutatorsForm.svelte';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import ScenarioSetupForm from './ScenarioSetupForm.svelte';
    import PolicyImagesModal from './PolicyImagesModal.svelte';
    import EventImagesModal from './EventImagesModal.svelte';
    import TechImagesModal from './TechImagesModal.svelte';
    import VoiceTestModal from './VoiceTestModal.svelte';
    import { MetricTooltip } from 'shared-ui';
    import { AudioButton, SoundTestModal } from 'shared-ui';
    import { audioSystem, SOUNDS, SOUND_ICONS } from '$lib/client/audio';
    import { POLICY_QUESTIONS } from '$lib/game/policy/policyQuestions';
    import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
    import { TECH_MILESTONES } from '$lib/game/techTree/techTreeMilestonesData';
    import { getDiscordInviteUrl } from '$lib/client/discordInvite';

    interface Props {
        onclose?: () => void;
        ongameCreated?: (event: { playerSlots: PlayerSlot[]; config: GameConfiguration; playerSetup: PlayerSetup }) => void;
    }

    let { onclose, ongameCreated }: Props = $props();

    let showSoundTestModal = $state(false);
    let showVoiceTestModal = $state(false);
    let showPolicyImagesModal = $state(false);
    let showEventImagesModal = $state(false);
    let showTechImagesModal = $state(false);

    const discordInviteUrl = getDiscordInviteUrl();

    const policyIds = $derived(POLICY_QUESTIONS.map((q) => q.id));
    const eventIds = $derived(BLACK_SWAN_EVENTS.map((e) => e.id));
    const techMilestoneIds = $derived(TECH_MILESTONES.map((m) => m.id));

    function formatSoundName(key: string): string {
        return key
            .split('_')
            .map(word => word.charAt(0) + word.slice(1).toLowerCase())
            .join(' ');
    }

    const soundList = $derived(
        Object.keys(SOUNDS).map((key) => ({
            key,
            name: formatSoundName(key),
            icon: SOUND_ICONS[key] || '\u266a'
        }))
    );

    async function handlePlaySound(soundKey: string) {
        const soundType = SOUNDS[soundKey as keyof typeof SOUNDS];
        await audioSystem.playSound(soundType);
    }

    // Player info
    let companyName = $state('');
    let selectedIndustry: Industry = $state('ai_ml');
    let selectedLocation: Location = $state('san_francisco');
    let selectedTier: StartingTier = $state('small');

    // Game settings
    let maxTimeRate = $state(DEFAULT_MAX_TIME_RATE);
    let baseTimeRate = $state(DEFAULT_BASE_TIME_RATE);
    let endYear = $state<number | null>(DEFAULT_END_YEAR);
    let policyScenario = $state<PolicyScenarioId | undefined>(undefined);
    let policyVoteTimeoutMs = $state(POLICY_VOTE_TIMEOUT_MS);

    let blackSwanMultiplier = $state(DEFAULT_BLACK_SWAN_MULTIPLIER);
    let inflationVolatilityMultiplier = $state(DEFAULT_INFLATION_VOLATILITY_MULTIPLIER);
    let btcPassiveAdoptionDailyK = $state(DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K);
    let negativeOutcomeBias = $state(DEFAULT_NEGATIVE_OUTCOME_BIAS);

    // Player slots
    let playerSlots: PlayerSlot[] = $state([]);
    let nextSlotIndex = 0;
    let activeTab = $state<'scenarios' | 'advanced'>('scenarios');
    let selectedScenarioId = $state<ScenarioId>('standard_easy');
    let humanPlayerCount = $state<HumanPlayerCount>(1);

    // Initialize slots on mount
    onMount(() => {
        const storedName = typeof window !== 'undefined' ? localStorage.getItem('its_player_name') : null;
        companyName = storedName || 'My Company';

        applySelectedScenarioPreset();
    });

    function setCompanyName(name: string) {
        companyName = name;
        playerSlots = playerSlots.map((slot) =>
            slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot
        );
    }

    function getNextSlotIndex(): number {
        const index = nextSlotIndex;
        nextSlotIndex++;
        return index;
    }

    function syncNextSlotIndex(): void {
        const highestSlotIndex = playerSlots.reduce((max, slot) => Math.max(max, slot.slotIndex), -1);
        nextSlotIndex = highestSlotIndex + 1;
    }

    function applySelectedScenarioPreset(): void {
        const applied = applyScenarioPreset({
            scenarioId: selectedScenarioId,
            humanPlayerCount,
            companyName: companyName.trim() || 'My Company',
            defaultLocation: 'san_francisco'
        });
        selectedIndustry = applied.selectedIndustry;
        selectedLocation = applied.selectedLocation;
        selectedTier = applied.selectedTier;
        policyScenario = applied.policyScenario;
        policyVoteTimeoutMs = applied.policyVoteTimeoutMs;
        blackSwanMultiplier = applied.blackSwanMultiplier;
        inflationVolatilityMultiplier = applied.inflationVolatilityMultiplier;
        btcPassiveAdoptionDailyK = applied.btcPassiveAdoptionDailyK;
        negativeOutcomeBias = applied.negativeOutcomeBias;
        playerSlots = applied.playerSlots;
        syncNextSlotIndex();
    }

    function handleHumanPlayerCountChange(count: HumanPlayerCount): void {
        humanPlayerCount = count;
        applySelectedScenarioPreset();
    }

    function handleScenarioChange(scenarioId: ScenarioId): void {
        selectedScenarioId = scenarioId;
        applySelectedScenarioPreset();
    }

    function addOpenSlot() {
        if (playerSlots.length >= MAX_CONFIGURATION_PLAYER_SLOTS) {
            return;
        }
        const slotIndex = getNextSlotIndex();
        playerSlots = [...playerSlots, {
            slotIndex,
            type: 'Open',
        }];
    }

    function addAIPlayer() {
        if (playerSlots.length >= MAX_CONFIGURATION_PLAYER_SLOTS) {
            return;
        }
        const aiSlots = playerSlots.filter((s): s is PlayerSlot & { type: 'AI' } => s.type === 'AI');
        const lastAi = aiSlots.length > 0 ? aiSlots[aiSlots.length - 1] : null;
        const lastAiDifficulty = lastAi?.difficulty ?? DEFAULT_AI_DIFFICULTY;
        const lastAiStance = lastAi?.stance ?? DEFAULT_AI_STANCE;
        const lastAiPreset = lastAi?.aiCompanyPreset;
        const slotIndex = getNextSlotIndex();
        const defaultName = lastAiPreset
            ? getUniquePresetCompanyName(lastAiPreset, playerSlots, slotIndex)
            : getDefaultPlayerName(slotIndex);
        playerSlots = [...playerSlots, {
            slotIndex,
            type: 'AI',
            name: defaultName,
            difficulty: lastAiDifficulty,
            stance: lastAiStance,
            aiCompanyPreset: lastAiPreset,
        }];
    }

    function addPresetAiCompetition() {
        let slots = [...playerSlots];
        let added = 0;
        for (const entry of PRESET_AI_COMPETITION) {
            if (slots.length >= MAX_CONFIGURATION_PLAYER_SLOTS) {
                break;
            }
            const slotIndex = getNextSlotIndex();
            if (entry.kind === 'standard') {
                slots = [
                    ...slots,
                    {
                        slotIndex,
                        type: 'AI',
                        name: getDefaultPlayerName(slotIndex),
                        difficulty: entry.difficulty,
                        stance: 'diversified' satisfies AiStance,
                    },
                ];
            } else {
                slots = [
                    ...slots,
                    {
                        slotIndex,
                        type: 'AI',
                        name: getUniquePresetCompanyName(entry.preset, slots, slotIndex),
                        difficulty: DEFAULT_AI_DIFFICULTY,
                        stance: AI_COMPANY_PRESET_STANCES[entry.preset],
                        aiCompanyPreset: entry.preset,
                    },
                ];
            }
            added += 1;
        }
        playerSlots = slots;
        if (added < PRESET_AI_COMPETITION.length) {
            alert(
                `Only ${added} of ${PRESET_AI_COMPETITION.length} preset competitors fit (player limit reached).`
            );
        }
    }

    function updateDifficulty(slotIndex: number, difficulty: AiDifficulty) {
        playerSlots = playerSlots.map(slot =>
            slot.slotIndex === slotIndex
                ? { ...slot, difficulty }
                : slot
        );
    }

    function updateStance(slotIndex: number, stance: AiStance) {
        playerSlots = playerSlots.map(slot =>
            slot.slotIndex === slotIndex ? { ...slot, stance } : slot
        );
    }

    function updatePreset(slotIndex: number, preset?: AiCompanyPreset) {
        playerSlots = playerSlots.map((slot) => {
            if (slot.slotIndex !== slotIndex) return slot;
            if (!preset) return { ...slot, aiCompanyPreset: undefined };
            return {
                ...slot,
                name: getUniquePresetCompanyName(preset, playerSlots, slotIndex),
                aiCompanyPreset: preset,
                stance: AI_COMPANY_PRESET_STANCES[preset]
            };
        });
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

        if (playerSlots.length < DEFAULT_MIN_PLAYERS) {
            alert(`At least ${DEFAULT_MIN_PLAYERS} players are required`);
            return;
        }

        const tierConfig = STARTING_TIERS[selectedTier];
        const config: GameConfiguration = {
            maxPlayers: playerSlots.length,
            aiPlayerCount: playerSlots.filter(s => s.type === 'AI').length,
            aiDifficulty: DEFAULT_AI_DIFFICULTY,
            policyScenario,
            startDate: new Date(),
            endCondition: endYear === null ? { type: 'any' } : { type: 'endYear', year: endYear },
            baseTimeRate,
            maxTimeRate,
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
            blackSwanMultiplier,
            inflationVolatilityMultiplier,
            btcPassiveAdoptionDailyK,
            bitcoinInitialAnnualVolatility: DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
            bitcoinVolatilityAdoptionReduction: DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION,
            negativeOutcomeBias,
            wealthWeight: DEFAULT_WEALTH_WEIGHT,
            humanityWeight: DEFAULT_HUMANITY_WEIGHT,
            policyVoteTimeoutMs,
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
</script>

<div class="config-overlay">
    <div class="config-container">
        <header>
            <h1>New Game Configuration</h1>
        </header>

        <div class="content">
            <div class="tab-header" role="tablist" aria-label="Configuration mode">
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'scenarios'}
                    class="tab-btn"
                    class:active={activeTab === 'scenarios'}
                    onclick={() => (activeTab = 'scenarios')}
                >
                    Scenarios
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'advanced'}
                    class="tab-btn"
                    class:active={activeTab === 'advanced'}
                    onclick={() => (activeTab = 'advanced')}
                >
                    Advanced Configuration
                </button>
            </div>

            {#if activeTab === 'scenarios'}
                <ScenarioSetupForm
                    {humanPlayerCount}
                    {selectedScenarioId}
                    scenarios={SCENARIO_OPTIONS}
                    onHumanPlayerCountChange={handleHumanPlayerCountChange}
                    onScenarioChange={handleScenarioChange}
                />
                <section class="company-name-section">
                    <h2>Your Company</h2>
                    <div class="company-row">
                        <label for="scenarioCompanyName">Company Name</label>
                        <input
                            id="scenarioCompanyName"
                            type="text"
                            value={companyName}
                            oninput={(e) => setCompanyName(e.currentTarget.value)}
                            placeholder="Enter company name"
                            class="company-input"
                            required
                        />
                    </div>
                </section>
            {:else}
                <PlayerSetupForm
                    {companyName}
                    {selectedIndustry}
                    {selectedLocation}
                    {selectedTier}
                    onCompanyNameChange={setCompanyName}
                    onIndustryChange={(industry) => selectedIndustry = industry}
                    onLocationChange={(location) => selectedLocation = location}
                    onTierChange={(tier) => selectedTier = tier}
                />

                <details class="game-settings-details">
                    <summary class="game-settings-summary">Game settings</summary>
                    <div class="game-settings-panel">
                        <GameSettingsForm
                            showHeading={false}
                            {maxTimeRate}
                            onMaxTimeRateChange={(rate) => {
                                maxTimeRate = rate;
                                baseTimeRate = Math.min(baseTimeRate, rate);
                            }}
                            {baseTimeRate}
                            onBaseTimeRateChange={(rate) => baseTimeRate = rate}
                            {endYear}
                            onEndYearChange={(year) => endYear = year}
                            {policyScenario}
                            onPolicyScenarioChange={(scenario) => (policyScenario = scenario)}
                            {policyVoteTimeoutMs}
                            onPolicyVoteTimeoutMsChange={(ms) => policyVoteTimeoutMs = ms}
                        />
                        <ScenarioMutatorsForm
                            showHeading={false}
                            {blackSwanMultiplier}
                            onBlackSwanMultiplierChange={(v) => blackSwanMultiplier = v}
                            {inflationVolatilityMultiplier}
                            onInflationVolatilityMultiplierChange={(v) => inflationVolatilityMultiplier = v}
                            {btcPassiveAdoptionDailyK}
                            onBtcPassiveAdoptionDailyKChange={(v) => btcPassiveAdoptionDailyK = v}
                            {negativeOutcomeBias}
                            onNegativeOutcomeBiasChange={(v) => negativeOutcomeBias = v}
                        />
                    </div>
                </details>

                <PlayerSlotsManager
                    {playerSlots}
                    onAddOpenSlot={addOpenSlot}
                    onAddAIPlayer={addAIPlayer}
                    onAddPresetAiCompetition={addPresetAiCompetition}
                    onUpdateDifficulty={updateDifficulty}
                    onUpdatePreset={updatePreset}
                    onUpdateStance={updateStance}
                    onRemoveSlot={removeSlot}
                />
                <section class="media-section">
                    <h2>Media</h2>
                    <div class="media-buttons">
                        <AudioButton audioSystem={audioSystem} />
                        {#if import.meta.env.DEV}
                            <MetricTooltip text="Test all game sounds">
                                <button
                                    type="button"
                                    class="media-btn"
                                    onclick={() => (showSoundTestModal = true)}
                                >
                                    Test Sounds
                                </button>
                            </MetricTooltip>
                        {/if}
                        <MetricTooltip text="Try different voices and speak custom text">
                            <button
                                type="button"
                                class="media-btn"
                                onclick={() => (showVoiceTestModal = true)}
                            >
                                Test Voice
                            </button>
                        </MetricTooltip>
                        <MetricTooltip text="Preview all policy decision images at full resolution">
                            <button
                                type="button"
                                class="media-btn"
                                onclick={() => (showPolicyImagesModal = true)}
                            >
                                Policy images
                            </button>
                        </MetricTooltip>
                        <MetricTooltip text="Preview all Black Swan event images at full resolution">
                            <button
                                type="button"
                                class="media-btn"
                                onclick={() => (showEventImagesModal = true)}
                            >
                                Event images
                            </button>
                        </MetricTooltip>
                        <MetricTooltip text="Preview all tech milestone images at full resolution">
                            <button
                                type="button"
                                class="media-btn"
                                onclick={() => (showTechImagesModal = true)}
                            >
                                Tech images
                            </button>
                        </MetricTooltip>
                    </div>
                </section>
            {/if}

            {#if discordInviteUrl}
                <p class="community-hint">
                    <a href={discordInviteUrl} target="_blank" rel="noopener noreferrer" class="community-link">
                        Community Discord
                    </a>
                    <span class="community-hint-rest"> — LFG, scheduling, voice during games</span>
                </p>
            {/if}
        </div>

        <footer>
            <button class="back-btn" onclick={handleClose}>
                Back
            </button>
            <button
                class="create-btn"
                onclick={handleCreateGame}
                disabled={playerSlots.length < DEFAULT_MIN_PLAYERS || !companyName.trim()}
            >
                Create Game
            </button>
        </footer>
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

{#if showVoiceTestModal}
    <VoiceTestModal
        isOpen={showVoiceTestModal}
        onclose={() => (showVoiceTestModal = false)}
    />
{/if}

{#if showPolicyImagesModal}
    <PolicyImagesModal
        isOpen={showPolicyImagesModal}
        policyIds={policyIds}
        onclose={() => (showPolicyImagesModal = false)}
    />
{/if}

{#if showEventImagesModal}
    <EventImagesModal
        isOpen={showEventImagesModal}
        eventIds={eventIds}
        onclose={() => (showEventImagesModal = false)}
    />
{/if}

{#if showTechImagesModal}
    <TechImagesModal
        isOpen={showTechImagesModal}
        milestoneIds={techMilestoneIds}
        onclose={() => (showTechImagesModal = false)}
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
        padding: 1rem;
    }

    .config-container {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        width: 100%;
        max-width: 600px;
        max-height: 90vh;
        overflow-y: auto;
        color: #e5e7eb;
    }

    header {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        padding: 0.75rem 1rem;
        border-bottom: 1px solid #374151;
    }

    h1 {
        margin: 0;
        font-size: 1.25rem;
        color: #a78bfa;
    }

    .content {
        padding: 0.75rem 1rem;
    }

    .tab-header {
        display: flex;
        gap: 0.45rem;
        margin-bottom: 0.75rem;
    }

    .tab-btn {
        flex: 1;
        padding: 0.45rem 0.6rem;
        font-size: 0.85rem;
        color: #9ca3af;
        border: 1px solid #4b5563;
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.22);
        cursor: pointer;
    }

    .tab-btn.active {
        color: #e5e7eb;
        border-color: #a855f7;
        background: rgba(168, 85, 247, 0.2);
    }

    .company-name-section {
        margin-bottom: 0.75rem;
    }

    .company-name-section h2 {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .company-row {
        display: grid;
        grid-template-columns: 180px 1fr;
        gap: 0.5rem 0.75rem;
        align-items: center;
    }

    .company-row label {
        font-size: 0.85rem;
        color: #9ca3af;
    }

    .company-input {
        width: 100%;
        min-width: 0;
        padding: 0.4rem 0.5rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 6px;
        color: #e5e7eb;
        font-size: 0.9rem;
    }

    .company-input:focus {
        outline: none;
        border-color: #a855f7;
    }

    footer {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.75rem 1rem;
        border-top: 1px solid #374151;
    }

    .back-btn {
        padding: 0.5rem 1.25rem;
        background: #374151;
        border: none;
        border-radius: 6px;
        color: #e5e7eb;
        font-size: 0.9rem;
        cursor: pointer;
    }

    .back-btn:hover {
        background: #4b5563;
    }

    .create-btn {
        padding: 0.5rem 1.25rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 6px;
        color: white;
        font-weight: 600;
        font-size: 0.9rem;
        cursor: pointer;
    }

    .create-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }

    .create-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .game-settings-details {
        margin-bottom: 0.75rem;
        border: 1px solid #374151;
        border-radius: 8px;
        overflow: hidden;
    }

    .game-settings-summary {
        list-style: none;
        cursor: pointer;
        padding: 0.5rem 0.65rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        user-select: none;
        background: rgba(0, 0, 0, 0.2);
    }

    .game-settings-summary::-webkit-details-marker {
        display: none;
    }

    .game-settings-summary::before {
        content: '\25b8';
        display: inline-block;
        margin-right: 0.35rem;
        font-size: 0.75em;
        transition: transform 0.15s ease;
    }

    .game-settings-details[open] .game-settings-summary::before {
        transform: rotate(90deg);
    }

    .game-settings-summary:hover {
        color: #d1d5db;
        background: rgba(0, 0, 0, 0.25);
    }

    .game-settings-panel {
        padding: 0 0.65rem 0.65rem;
        border-top: 1px solid #374151;
    }

    .media-section {
        margin-bottom: 0.75rem;
    }

    .media-section h2 {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .media-buttons {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;
    }

    .media-btn {
        padding: 0.35rem 0.6rem;
        font-size: 0.8rem;
        background: #374151;
        border: none;
        border-radius: 6px;
        color: #e5e7eb;
        cursor: pointer;
    }

    .media-btn:hover {
        background: #4b5563;
    }

    .community-hint {
        margin: 0.5rem 0 0;
        font-size: 0.8rem;
        color: #9ca3af;
        line-height: 1.4;
    }

    .community-link {
        color: #a78bfa;
        font-weight: 600;
        text-decoration: underline;
        text-underline-offset: 2px;
    }

    .community-link:hover {
        color: #c4b5fd;
    }

    .community-hint-rest {
        color: #9ca3af;
    }

</style>
