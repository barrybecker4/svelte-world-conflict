<script lang="ts">
    import { Button, Panel, Section, SoundTestModal } from 'shared-ui';
    import { createEventDispatcher, onMount } from 'svelte';
    import { NameInput } from 'shared-ui';
    import type { PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
    import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { loadPlayerName, savePlayerName } from '#lib/client/stores/clientStorage.js';
    import { audioSystem, SOUNDS, SOUND_ICONS } from '#lib/client/audio/index.js';
    import PlayerSlotsSection from './PlayerSlotsSection.svelte';
    import GameSettingsSection from './GameSettingsSection.svelte';
    import { generateUniqueAiName, updateAllAiNames } from './aiNameUtils';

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
        randomPropertyDistribution: false,
        randomTurnOrder: true
    };

    $: activePlayerCount = playerSlots.filter(s => s.type === 'Set' || s.type === 'AI' || s.type === 'Open').length;
    $: canCreateGame = activePlayerCount >= GALACTOPOLY_CONSTANTS.MIN_PLAYERS && playerName.trim().length > 0;

    function handleNameSubmitted({ name }: { name: string }) {
        playerName = name;
        savePlayerName(playerName);
        showNameInput = false;
        initializeSlots();
    }

    function initializeSlots() {
        // Start with creator and one AI
        const initialSlots: PlayerSlot[] = [
            {
                slotIndex: 0,
                type: 'Set',
                name: playerName,
                defaultName: playerName
            },
            {
                slotIndex: 1,
                type: 'AI',
                name: '',
                defaultName: '',
                difficulty: 'easy'
            }
        ];
        // Generate unique names for all AI slots
        playerSlots = updateAllAiNames(initialSlots);
    }

    function addAIPlayer() {
        if (playerSlots.length >= GALACTOPOLY_CONSTANTS.MAX_PLAYERS) return;
        const slotIndex = playerSlots.length;
        const newSlot: PlayerSlot = {
            slotIndex,
            type: 'AI',
            name: '',
            defaultName: '',
            difficulty: 'easy'
        };
        // Update all AI names to ensure uniqueness (including the new slot)
        playerSlots = updateAllAiNames([...playerSlots, newSlot]);
    }

    function addOpenSlot() {
        if (playerSlots.length >= GALACTOPOLY_CONSTANTS.MAX_PLAYERS) return;
        const slotIndex = playerSlots.length;
        playerSlots = [
            ...playerSlots,
            {
                slotIndex,
                type: 'Open'
            }
        ];
    }

    function removeSlot(slotIndex: number) {
        if (slotIndex === 0) return; // Can't remove creator
        const updatedSlots = playerSlots.filter(s => s.slotIndex !== slotIndex);
        // Recalculate slot indices and update AI names
        const reindexedSlots = updatedSlots.map((slot, index) => ({
            ...slot,
            slotIndex: index
        }));
        playerSlots = updateAllAiNames(reindexedSlots);
    }

    function updateDifficulty(slotIndex: number, difficulty: 'easy' | 'medium' | 'hard') {
        const updatedSlots = playerSlots.map(slot =>
            slot.slotIndex === slotIndex ? { ...slot, difficulty, name: '', defaultName: '' } : slot
        );
        // Update all AI names to ensure uniqueness after difficulty change
        playerSlots = updateAllAiNames(updatedSlots);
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
        <NameInput initialName={playerName} onsubmit={handleNameSubmitted} />
    </div>
{:else}
    <div class="config-overlay">
        <Panel variant="dark" customClass="config-panel">
            <Section title="Game Configuration" borderBottom={true}>
                <PlayerSlotsSection
                    {playerSlots}
                    {activePlayerCount}
                    onAddAI={addAIPlayer}
                    onAddOpenSlot={addOpenSlot}
                    onRemoveSlot={removeSlot}
                    onUpdateDifficulty={updateDifficulty}
                />

                <GameSettingsSection
                    {settings}
                    {showSoundTestModal}
                    onSettingsChange={newSettings => {
                        settings = newSettings;
                    }}
                    onShowSoundTest={() => {
                        showSoundTestModal = true;
                    }}
                />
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
        onclose={() => (showSoundTestModal = false)}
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

    .actions {
        display: flex;
        gap: 1rem;
        justify-content: center;
    }
</style>
