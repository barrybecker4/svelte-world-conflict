<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, Button, Panel, Section } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { AiDifficulty, PlayerSlot } from '#lib/game/entities/gameTypes.js';
    import {
        WEB_HOCKEY_CONSTANTS,
        type FrictionOption,
        type ScoreToOption
    } from '#lib/game/constants/gameConstants.js';
    import {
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
        onEditName?: () => void;
        onGameCreated?: (detail: {
            playerSlots: PlayerSlot[];
            settings: { tableSize: number; scoreTo: ScoreToOption; puckFriction: FrictionOption };
        }) => void | Promise<void>;
    }

    let { onBackHome, onEditName, onGameCreated }: Props = $props();

    let tableSize = $state(2);
    let scoreTo = $state<ScoreToOption>(WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO);
    let puckFriction = $state<FrictionOption>(WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION);
    let playerSlots: PlayerSlot[] = $state([]);
    let isInitialLoad = $state(true);
    let playerName = $state('');
    let creating = $state(false);
    let createError = $state<string | null>(null);

    const canCreate = $derived(playerSlots.length >= WEB_HOCKEY_CONSTANTS.MIN_PLAYERS);

    onMount(() => {
        playerName = loadPlayerName()?.trim() || '';
        const saved = loadGameConfiguration();
        if (saved) {
            tableSize = saved.tableSize;
            scoreTo = saved.scoreTo;
            puckFriction = saved.puckFriction ?? WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION;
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

    /** Single-flight: spinner stays until the waiting room opens or creation fails. */
    async function createGame() {
        if (!canCreate || creating) return;
        creating = true;
        createError = null;
        // Unlock while this click is still an activating gesture — arena drag alone
        // cannot unlock touch Web Audio until finger-up (HTML activation rules).
        audioSystem.unlockFromUserGesture();
        void audioSystem.enable();
        try {
            await onGameCreated?.({ playerSlots, settings: { tableSize, scoreTo, puckFriction } });
        } catch (err) {
            createError = err instanceof Error ? err.message : 'Failed to create game';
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

        <Section title="Configure Web Hockey" borderBottom={true} padding="8px" />

        <Section title="Game Settings" borderBottom={true}>
            <GameSettingsPanel
                {tableSize}
                {scoreTo}
                {puckFriction}
                onTableSizeChange={handleTableSizeChange}
                onScoreToChange={v => (scoreTo = v)}
                onPuckFrictionChange={v => (puckFriction = v)}
            />
        </Section>

        <Section title="Players ({playerSlots.length})" borderBottom={true}>
            {#if onEditName && playerName}
                <p class="host-name-row" data-testid="host-name-row">
                    You are hosting as <strong>{playerName}</strong>
                    <Button variant="ghost" size="sm" onclick={onEditName} data-testid="change-host-name">
                        Change name
                    </Button>
                </p>
            {/if}
            <p class="hint">
                Leave slots Open for others to join, or set them to AI. The host can Start Anyway before every seat is
                filled; empty Open seats become AI players.
            </p>
            <PlayerSlotsManager
                {playerSlots}
                onDifficultyChange={handleDifficultyChange}
                onSetAI={handleSetAI}
                onSetOpen={handleSetOpen}
            />
        </Section>

        <Section title="" borderBottom={false}>
            <div class="create-row">
                <Button
                    variant="primary"
                    size="md"
                    onclick={createGame}
                    disabled={!canCreate || creating}
                    loading={creating}
                    customClass="create-btn"
                    data-testid="create-game-btn"
                >
                    {creating ? 'Creating…' : 'Create Game'}
                </Button>
                {#if createError}
                    <p class="create-error" role="alert">{createError}</p>
                {/if}
            </div>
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
    .host-name-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
        margin: 0 0 0.75rem;
        font-size: 0.9rem;
        color: var(--text-secondary, #cbd5e1);
    }

    .hint {
        font-size: 0.8rem;
        color: #94a3b8;
        margin: 0 0 0.75rem;
    }
    .create-row {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
    }
    .create-error {
        margin: 0;
        color: var(--text-error, #f87171);
        font-size: 0.875rem;
        text-align: center;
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
