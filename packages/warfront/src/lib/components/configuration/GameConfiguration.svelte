<script lang="ts">
    import { onMount } from 'svelte';
    import { Accordion, AccordionItem, AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { AiDifficulty, MatchMode, PlayerSlot, ScorchedEarthFade } from '#lib/game/entities/gameTypes.js';
    import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import {
        addAISlot,
        addOpenSlot,
        applyTeamPreset,
        createDefaultSlots,
        removeSlot,
        setSlot0Name,
        setSlotDifficulty,
        setSlotTeamId
    } from '#lib/client/configuration/playerSlots.js';
    import { ensureSpawnAssignments } from '#lib/game/maps/spawnAssignments.js';
    import { loadPlayerName, saveGameConfiguration, loadGameConfiguration } from '#lib/client/stores/clientStorage.js';
    import { ARENAS, DEFAULT_ARENA_ID, type ArenaId } from '#lib/game/maps/arenaDefs.js';
    import { clampSlotTeams, maxTeamCount, validateTeamSetup } from '#lib/game/teams/teams.js';
    import PlayerSlotsManager from './PlayerSlotsManager.svelte';
    import GameSettingsPanel from './GameSettingsPanel.svelte';
    import ArenaPicker from './ArenaPicker.svelte';
    import ArenaSpawnPreview from './ArenaSpawnPreview.svelte';

    const cfg = WARFRONT_CONSTANTS.CONFIG;

    interface Props {
        onBackHome?: () => void;
        /** Reopen the callsign screen so the host can rename before creating the game. */
        onEditName?: () => void;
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
        }) => void | Promise<void>;
    }

    let { onBackHome, onEditName, onGameCreated }: Props = $props();

    let playerSlots: PlayerSlot[] = $state([]);
    const hostName = $derived(playerSlots.find(s => s.slotIndex === 0)?.name ?? '');
    let arenaId = $state<ArenaId>(DEFAULT_ARENA_ID);
    let fogOfWar = $state(true);
    let gameSpeed = $state<number>(cfg.GAME_SPEED.default);
    let unitCap = $state<number>(cfg.UNIT_CAP.default);
    let scorchedEarthFade = $state<ScorchedEarthFade>(cfg.SCORCHED_EARTH_FADE.default);
    let matchMode = $state<MatchMode>('ffa');
    let isInitialLoad = $state(true);
    /** Create request in flight: disable the button so a slow API cannot be double-submitted. */
    let creating = $state(false);
    let teamError = $state<string | null>(null);
    let openSection = $state<string | null>('players');

    const padCount = $derived(ARENAS[arenaId].spawns.length);
    const arena = $derived(ARENAS[arenaId]);
    const arenaTooSmall = $derived(playerSlots.length > arena.maxPlayers);
    const arenaFull = $derived(playerSlots.length >= arena.maxPlayers);
    const teamCount = $derived(maxTeamCount(arena.maxPlayers));

    function withEnsuredSpawns(slots: PlayerSlot[], pads = padCount): PlayerSlot[] {
        return ensureSpawnAssignments(slots, pads);
    }

    onMount(() => {
        const currentName = loadPlayerName()?.trim() || '';
        const savedConfig = loadGameConfiguration();
        let nextArena = DEFAULT_ARENA_ID;
        let slots: PlayerSlot[] = [];
        if (savedConfig) {
            if (savedConfig.playerSlots?.length) slots = savedConfig.playerSlots;
            if (savedConfig.arenaId != null) nextArena = savedConfig.arenaId;
            if (savedConfig.fogOfWar != null) fogOfWar = savedConfig.fogOfWar;
            if (savedConfig.gameSpeed != null) gameSpeed = savedConfig.gameSpeed;
            if (savedConfig.unitCap != null) unitCap = savedConfig.unitCap;
            if (savedConfig.scorchedEarthFade != null) scorchedEarthFade = savedConfig.scorchedEarthFade;
            if (savedConfig.matchMode != null) matchMode = savedConfig.matchMode;
        }
        arenaId = nextArena;
        if (slots.length === 0) {
            slots = createDefaultSlots(currentName);
        } else if (currentName) {
            slots = setSlot0Name(slots, currentName);
        }
        playerSlots = withEnsuredSpawns(slots, ARENAS[nextArena].spawns.length);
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

    function handleArenaChange(next: ArenaId) {
        arenaId = next;
        const slots = matchMode === 'teams' ? clampSlotTeams(playerSlots, maxTeamCount(ARENAS[next].maxPlayers)) : playerSlots;
        playerSlots = withEnsuredSpawns(slots, ARENAS[next].spawns.length);
    }

    function handleAddOpenSlot() {
        const next = addOpenSlot(playerSlots, arena.maxPlayers, matchMode);
        if (next) playerSlots = withEnsuredSpawns(next);
    }

    function handleAddAIPlayer() {
        const next = addAISlot(playerSlots, arena.maxPlayers, matchMode);
        if (next) playerSlots = withEnsuredSpawns(next);
    }

    function handleRemoveSlot(slotIndex: number) {
        const next = removeSlot(playerSlots, slotIndex);
        if (next) playerSlots = withEnsuredSpawns(next);
    }

    function handleDifficultyChange(slotIndex: number, difficulty: AiDifficulty) {
        playerSlots = setSlotDifficulty(playerSlots, slotIndex, difficulty);
    }

    function handleTeamChange(slotIndex: number, teamId: number) {
        playerSlots = setSlotTeamId(playerSlots, slotIndex, teamId);
    }

    function handleMatchModeChange(mode: MatchMode) {
        if (mode === matchMode) return;
        matchMode = mode;
        playerSlots = withEnsuredSpawns(applyTeamPreset(playerSlots, mode === 'ffa' ? 'ffa' : 'alternate'));
    }

    async function createGame() {
        if (teamError || creating) return;
        creating = true;
        try {
            await onGameCreated?.({
                playerSlots: withEnsuredSpawns(playerSlots),
                settings: { arenaId, fogOfWar, gameSpeed, unitCap, scorchedEarthFade, matchMode }
            });
        } finally {
            creating = false;
        }
    }
</script>

<div class="game-configuration">
    <Panel variant="dark" blur={true} customClass="config-panel">
        <div class="config-nav">
            <Button variant="ghost" size="sm" onclick={() => onBackHome?.()}>Home</Button>
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        </div>

        <Section title="Configure Warfront" borderBottom={true} padding="8px" />

        <Accordion bind:value={openSection} customClass="config-accordion">
            <AccordionItem id="arena" title="Arena">
                <div class="arena-section">
                    <ArenaPicker {arenaId} playerCount={playerSlots.length} onArenaChange={handleArenaChange} />
                    <p class="arena-description">{arena.description}</p>
                    {#if arenaTooSmall}
                        <p class="arena-warning" data-testid="arena-capacity-warning">
                            {arena.name} supports up to {arena.maxPlayers} players; you have {playerSlots.length}
                            slots. The match will start on Cinderfields instead — pick a larger arena or remove
                            slots.
                        </p>
                    {/if}
                    <ArenaSpawnPreview
                        {arenaId}
                        {playerSlots}
                        {matchMode}
                        onSlotsChange={slots => (playerSlots = slots)}
                    />
                </div>
            </AccordionItem>

            <AccordionItem id="battle" title="Battle Settings">
                <GameSettingsPanel
                    {fogOfWar}
                    {gameSpeed}
                    {unitCap}
                    {scorchedEarthFade}
                    {matchMode}
                    onFogOfWarChange={v => (fogOfWar = v)}
                    onGameSpeedChange={v => (gameSpeed = v)}
                    onUnitCapChange={v => (unitCap = v)}
                    onScorchedEarthFadeChange={v => (scorchedEarthFade = v)}
                    onMatchModeChange={handleMatchModeChange}
                />
            </AccordionItem>

            <AccordionItem id="players" title="Players ({playerSlots.length}/{arena.maxPlayers})">
                {#if onEditName && hostName}
                    <p class="host-name-row" data-testid="host-name-row">
                        You are hosting as <strong>{hostName}</strong>
                        <Button variant="ghost" size="sm" onclick={onEditName} data-testid="change-host-name">
                            Change name
                        </Button>
                    </p>
                {/if}
                <div class="match-mode-row" data-testid="players-match-mode">
                    {#if matchMode === 'teams'}
                        <span>Teams: pick each commander's team below.</span>
                        <Button variant="ghost" size="sm" onclick={() => handleMatchModeChange('ffa')}>
                            Switch to free-for-all
                        </Button>
                    {:else}
                        <span>Free-for-all: every commander fights alone.</span>
                        <Button
                            variant="ghost"
                            size="sm"
                            onclick={() => handleMatchModeChange('teams')}
                            data-testid="players-play-teams"
                        >
                            Play in teams
                        </Button>
                    {/if}
                </div>
                <PlayerSlotsManager
                    {playerSlots}
                    {matchMode}
                    {teamCount}
                    onRemove={handleRemoveSlot}
                    onDifficultyChange={handleDifficultyChange}
                    onTeamChange={handleTeamChange}
                />
                {#if teamError}
                    <p class="team-error" data-testid="team-setup-error">{teamError}</p>
                {/if}
                <div class="slot-actions">
                    <Button variant="secondary" size="sm" disabled={arenaFull} onclick={handleAddOpenSlot}>
                        + Open Slot
                    </Button>
                    <Button variant="secondary" size="sm" disabled={arenaFull} onclick={handleAddAIPlayer}>
                        + AI Commander
                    </Button>
                </div>
                {#if arenaFull}
                    <p class="arena-full-hint" data-testid="arena-full-hint">
                        {arena.name} has room for {arena.maxPlayers} commanders. Pick a larger arena to add more.
                    </p>
                {/if}
            </AccordionItem>
        </Accordion>

        <Section title="" borderBottom={false}>
            <Button
                variant="primary"
                size="md"
                onclick={createGame}
                disabled={!!teamError || creating}
                loading={creating}
                customClass="create-btn"
                data-testid="create-game-button"
            >
                {creating ? 'Creating game…' : 'Create Game'}
            </Button>
        </Section>
    </Panel>
</div>

<style>
    .arena-full-hint {
        margin: 0.5rem 0 0;
        font-size: 0.8rem;
        color: var(--text-secondary);
    }

    .match-mode-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.5rem;
        margin: 0 0 0.5rem;
        font-size: 0.8rem;
        color: var(--text-secondary);
    }

    .host-name-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.5rem;
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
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
        max-width: 720px;
        flex-direction: column;
        display: flex;
    }
    :global(.config-accordion) {
        margin: 0.5rem 0 0.25rem;
    }
    .config-nav {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: var(--space-2, 8px);
    }
    .arena-section {
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
    }
    .arena-description {
        margin: 0;
        font-size: 0.75rem;
        color: var(--text-secondary);
        opacity: 0.8;
    }
    .arena-warning {
        margin: 0;
        font-size: 0.75rem;
        color: #fbbf24;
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
    :global(.config-panel .section-base:last-child .section-content) {
        display: flex;
        justify-content: center;
    }
    :global(.create-btn) {
        width: 100%;
        max-width: 16rem;
    }
</style>
