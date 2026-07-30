<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { AiDifficulty, MatchMode, PlayerSlot, ScorchedEarthFade } from '$lib/game/entities/gameTypes';
    import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
    import {
        addAISlot,
        addOpenSlot,
        applyTeamPreset,
        createDefaultSlots,
        removeSlot,
        setSlot0Name,
        setSlotDifficulty,
        setSlotTeamId
    } from '$lib/client/configuration/playerSlots';
    import { loadPlayerName, saveGameConfiguration, loadGameConfiguration } from '$lib/client/stores/clientStorage';
    import { DEFAULT_ARENA_ID, type ArenaId } from '$lib/game/maps/arenaDefs';
    import { validateTeamSetup } from '$lib/game/teams/teams';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';

    const cfg = WARFRONT_CONSTANTS.CONFIG;

    interface Props {
        onBackHome?: () => void;
        onGameCreated?: (detail: {
            playerSlots: PlayerSlot[];
            settings: {
                arenaId: ArenaId;
                fogOfWar: boolean;
                gameSpeed: number;
                unitCap: number;
                scorchedEarthFade: ScorchedEarthFade;
                matchMode: MatchMode;
            };
        }) => void;
    }

    let { onBackHome, onGameCreated }: Props = $props();

    let playerSlots: PlayerSlot[] = $state([]);
    let arenaId = $state<ArenaId>(DEFAULT_ARENA_ID);
    let fogOfWar = $state(true);
    let gameSpeed = $state<number>(cfg.GAME_SPEED.default);
    let unitCap = $state<number>(cfg.UNIT_CAP.default);
    let scorchedEarthFade = $state<ScorchedEarthFade>(cfg.SCORCHED_EARTH_FADE.default);
    let matchMode = $state<MatchMode>('ffa');
    let isInitialLoad = $state(true);
    let teamError = $state<string | null>(null);

    onMount(() => {
        const currentName = loadPlayerName()?.trim() || '';
        const savedConfig = loadGameConfiguration();
        if (savedConfig) {
            if (savedConfig.playerSlots?.length) playerSlots = savedConfig.playerSlots;
            if (savedConfig.arenaId != null) arenaId = savedConfig.arenaId;
            if (savedConfig.fogOfWar != null) fogOfWar = savedConfig.fogOfWar;
            if (savedConfig.gameSpeed != null) gameSpeed = savedConfig.gameSpeed;
            if (savedConfig.unitCap != null) unitCap = savedConfig.unitCap;
            if (savedConfig.scorchedEarthFade != null) scorchedEarthFade = savedConfig.scorchedEarthFade;
            if (savedConfig.matchMode != null) matchMode = savedConfig.matchMode;
        }
        if (playerSlots.length === 0) {
            playerSlots = createDefaultSlots(currentName);
        } else if (currentName) {
            playerSlots = setSlot0Name(playerSlots, currentName);
        }
        isInitialLoad = false;
    });

    $effect(() => {
        if (isInitialLoad) return;
        saveGameConfiguration({
            playerSlots,
            arenaId,
            fogOfWar,
            gameSpeed,
            unitCap,
            scorchedEarthFade,
            matchMode
        });
    });

    $effect(() => {
        teamError = validateTeamSetup(playerSlots, matchMode);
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

    function handleTeamChange(slotIndex: number, teamId: number) {
        playerSlots = setSlotTeamId(playerSlots, slotIndex, teamId);
    }

    function handleMatchModeChange(mode: MatchMode) {
        matchMode = mode;
        playerSlots = applyTeamPreset(playerSlots, mode === 'ffa' ? 'ffa' : 'halves');
    }

    function createGame() {
        if (teamError) return;
        onGameCreated?.({
            playerSlots,
            settings: { arenaId, fogOfWar, gameSpeed, unitCap, scorchedEarthFade, matchMode }
        });
    }
</script>

<div class="game-configuration">
    <Panel variant="dark" blur={true} customClass="config-panel">
        <div class="config-nav">
            <Button variant="ghost" size="sm" onclick={() => onBackHome?.()}>Home</Button>
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        </div>

        <Section title="Configure Warfront" borderBottom={true} padding="8px" />

        <Section title="" borderBottom={true} padding="0">
            <details class="world-settings-details" open>
                <summary class="world-settings-summary">Battle Settings</summary>
                <div class="world-settings-panel">
                    <GameSettingsPanel
                        {arenaId}
                        {fogOfWar}
                        {gameSpeed}
                        {unitCap}
                        {scorchedEarthFade}
                        {matchMode}
                        playerCount={playerSlots.length}
                        onArenaChange={v => (arenaId = v)}
                        onFogOfWarChange={v => (fogOfWar = v)}
                        onGameSpeedChange={v => (gameSpeed = v)}
                        onUnitCapChange={v => (unitCap = v)}
                        onScorchedEarthFadeChange={v => (scorchedEarthFade = v)}
                        onMatchModeChange={handleMatchModeChange}
                    />
                </div>
            </details>
        </Section>

        <Section title="Players ({playerSlots.length}/{WARFRONT_CONSTANTS.MAX_PLAYERS})" borderBottom={true}>
            <PlayerSlotsManager
                {playerSlots}
                {matchMode}
                onRemove={handleRemoveSlot}
                onDifficultyChange={handleDifficultyChange}
                onTeamChange={handleTeamChange}
            />
            {#if teamError}
                <p class="team-error" data-testid="team-setup-error">{teamError}</p>
            {/if}
            <div class="slot-actions">
                <Button variant="secondary" size="sm" onclick={handleAddOpenSlot}>+ Open Slot</Button>
                <Button variant="secondary" size="sm" onclick={handleAddAIPlayer}>+ AI Commander</Button>
            </div>
        </Section>

        <Section title="" borderBottom={false}>
            <Button
                variant="primary"
                size="md"
                onclick={createGame}
                disabled={!!teamError}
                customClass="create-btn"
                data-testid="create-game-button"
            >
                Create Game
            </Button>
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
    .team-error {
        margin: 0.5rem 0 0;
        font-size: 0.8rem;
        color: #fbbf24;
    }
    .world-settings-details {
        padding: 16px;
    }
    .world-settings-summary {
        list-style: none;
        cursor: pointer;
        margin: 0;
        color: var(--text-primary);
        font-size: 1.1rem;
        font-weight: 600;
        line-height: 1.4;
        user-select: none;
    }
    .world-settings-summary::-webkit-details-marker {
        display: none;
    }
    .world-settings-summary::before {
        content: '\25b8';
        display: inline-block;
        margin-right: 0.35rem;
        font-size: 0.75em;
        transition: transform 0.15s ease;
    }
    .world-settings-details[open] .world-settings-summary::before {
        transform: rotate(90deg);
    }
    .world-settings-details[open] .world-settings-summary {
        margin-bottom: 0.5rem;
    }
    .world-settings-panel {
        padding-top: 0.25rem;
    }
    :global(.config-panel .section-base:last-child .section-content) {
        display: flex;
        justify-content: center;
    }
    :global(.create-btn) {
        width: 100%;
        max-width: 16rem;
    }
</style>
