<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { AiDifficulty, PlayerSlot } from '#lib/game/entities/gameTypes.js';
    import {
        WEB_HOCKEY_CONSTANTS,
        isFrictionOption,
        type FrictionOption,
        type ScoreToOption
    } from '#lib/game/constants/gameConstants.js';
    import {
        allSeatsFilled,
        createDefaultSlots,
        resizeSlots,
        setSlot0Name,
        setSlotDifficulty,
        setSlotType
    } from '#lib/client/configuration/playerSlots.js';
    import { loadPlayerName, saveGameConfiguration, loadGameConfiguration } from '#lib/client/stores/clientStorage.js';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';

    interface Props {
        onBackHome?: () => void;
        onGameCreated?: (detail: {
            playerSlots: PlayerSlot[];
            settings: { tableSize: number; scoreTo: ScoreToOption; puckFriction: FrictionOption };
        }) => void;
    }

    let { onBackHome, onGameCreated }: Props = $props();

    let tableSize = $state(2);
    let scoreTo = $state<ScoreToOption>(WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO);
    let puckFriction = $state<FrictionOption>(WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION);
    let playerSlots: PlayerSlot[] = $state([]);
    let isInitialLoad = $state(true);
    let playerName = $state('');

    const canCreate = $derived(playerSlots.length >= WEB_HOCKEY_CONSTANTS.MIN_PLAYERS);
    const startsImmediately = $derived(allSeatsFilled(playerSlots));

    onMount(() => {
        playerName = loadPlayerName()?.trim() || '';
        const saved = loadGameConfiguration();
        if (saved) {
            tableSize = saved.tableSize ?? 2;
            scoreTo = saved.scoreTo ?? WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO;
            puckFriction = isFrictionOption(saved.puckFriction)
                ? saved.puckFriction
                : WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION;
            if (saved.playerSlots?.length) {
                playerSlots = resizeSlots(saved.playerSlots, tableSize, playerName);
            }
        }
        if (playerSlots.length === 0) {
            playerSlots = createDefaultSlots(playerName, tableSize);
        } else if (playerName) {
            playerSlots = setSlot0Name(playerSlots, playerName);
        }
        isInitialLoad = false;
    });

    $effect(() => {
        if (isInitialLoad) return;
        saveGameConfiguration({ tableSize, scoreTo, puckFriction, playerSlots });
    });

    function handleTableSizeChange(n: number) {
        tableSize = n;
        playerSlots = resizeSlots(playerSlots, n, playerName);
    }

    function handleDifficultyChange(slotIndex: number, difficulty: AiDifficulty) {
        playerSlots = setSlotDifficulty(playerSlots, slotIndex, difficulty);
    }

    function handleSetAI(slotIndex: number) {
        if (slotIndex === 0) return;
        playerSlots = setSlotType(playerSlots, slotIndex, 'AI');
    }

    function handleSetOpen(slotIndex: number) {
        if (slotIndex === 0) return;
        playerSlots = setSlotType(playerSlots, slotIndex, 'Open');
    }

    function createGame() {
        if (!canCreate) return;
        // Unlock while this click is still an activating gesture — arena drag alone
        // cannot unlock touch Web Audio until finger-up (HTML activation rules).
        audioSystem.unlockFromUserGesture();
        void audioSystem.enable();
        onGameCreated?.({ playerSlots, settings: { tableSize, scoreTo, puckFriction } });
    }
</script>

<div class="game-configuration">
    <Panel variant="dark" blur={true} customClass="config-panel">
        <div class="config-nav">
            <Button variant="ghost" size="sm" onclick={() => onBackHome?.()}>Home</Button>
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        </div>

        <Section title="Configure Web Hockey" borderBottom={true} padding="8px" />

        <Section title="Match Settings" borderBottom={true}>
            <GameSettingsPanel
                {tableSize}
                {scoreTo}
                {puckFriction}
                onTableSizeChange={handleTableSizeChange}
                onScoreToChange={v => (scoreTo = v)}
                onPuckFrictionChange={v => (puckFriction = v)}
            />
        </Section>

        <Section title="Seats ({playerSlots.length})" borderBottom={true}>
            <p class="hint">
                Leave seats Open for others to join, or set them to AI. Starting a match requires every seat filled.
            </p>
            <PlayerSlotsManager
                {playerSlots}
                onDifficultyChange={handleDifficultyChange}
                onSetAI={handleSetAI}
                onSetOpen={handleSetOpen}
            />
        </Section>

        <Section title="" borderBottom={false}>
            <Button
                variant="primary"
                size="md"
                onclick={createGame}
                disabled={!canCreate}
                customClass="create-btn"
            >
                {startsImmediately ? 'Create & Play' : 'Create Lobby'}
            </Button>
        </Section>
    </Panel>
</div>

<style>
    .game-configuration {
        min-height: 100vh;
        background: linear-gradient(160deg, #0f172a 0%, #134e4a 50%, #0f766e 100%);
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
    .hint {
        font-size: 0.8rem;
        color: #94a3b8;
        margin: 0 0 0.75rem;
    }
    :global(.create-btn) {
        width: 100%;
        max-width: 20rem;
    }
    :global(.config-panel .section-base:last-child .section-content) {
        display: flex;
        justify-content: center;
    }
</style>
