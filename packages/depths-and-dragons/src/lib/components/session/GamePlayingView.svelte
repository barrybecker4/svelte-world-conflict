<script lang="ts">
    import { Button, FeedbackButton, shouldShowRoomConnectionDevHints } from 'shared-ui';
    import ChatPanel from '#lib/components/chat/ChatPanel.svelte';
    import PartySheets from '#lib/components/party/PartySheets.svelte';
    import SceneImage from '#lib/components/scene/SceneImage.svelte';
    import DMStatus from '#lib/components/session/DMStatus.svelte';
    import DismissibleAlert from '#lib/components/shared/DismissibleAlert.svelte';
    import DndInstructionsModal from '#lib/components/modals/DndInstructionsModal.svelte';
    import PauseControls from '#lib/components/session/PauseControls.svelte';
    import PartyGroupStatus from '#lib/components/party/PartyGroupStatus.svelte';
    import ScenarioObjectives from '#lib/components/scenario/ScenarioObjectives.svelte';
    import GameEndOverlay from '#lib/components/session/GameEndOverlay.svelte';
    import LevelUpCeremonyOverlay from '#lib/components/levelUp/LevelUpCeremonyOverlay.svelte';
    import ExplorationMap from '#lib/components/exploration/ExplorationMap.svelte';
    import PlaySplitPane from '#lib/components/session/PlaySplitPane.svelte';
    import DiceTheater from '#lib/components/dice/DiceTheater.svelte';
    import {
        actionTextForRoomExit,
        movementIntentForLevelTransition,
        movementIntentForRoomExit
    } from '@dnd/game-core/map/view/mapClientMovement';
    import type { MovementIntent } from '@dnd/game-core/turn/plan/playerBeatPlan';
    import type { OocIntent } from '@dnd/game-core/chat/oocIntent';
    import type { LevelTransitionExitView, RoomExitView } from '@dnd/game-core/map/view/explorationMapFormat';
    import type { ChatMessage, GameRecord, PendingLevelUp, TheaterRollBatch } from '@dnd/game-core/types';
    import type { AbilityKey } from '@dnd/game-core/sheet/progression/levelUpTypes';
    import type { Spell } from '@dnd/game-core/types';
    import type { DmPhase } from '#lib/client/dmPhase.js';
    import { resolveSheetKey } from '@dnd/game-core/sheet/sheetKeys';

    interface TheaterView {
        batches: TheaterRollBatch[];
        revealCount: number;
        collapsed: boolean;
        animating: boolean;
    }

    interface PlayAlert {
        id: string;
        message: string;
        variant: 'error' | 'info' | 'warn';
        role?: 'status';
        onDismiss: () => void;
    }

    interface Props {
        game: GameRecord;
        scenarioTitle: string;
        dmPhase: DmPhase;
        dmError: string | null;
        tableConnected: boolean;
        sessionConnected: boolean;
        sessionConnectError: string | null;
        castError: string | null;
        bookkeepingError: string | null;
        sessionWorkerWarning: string | null;
        sceneImageError: string | null;
        isGameCompleted: boolean;
        displayOutcome: 'success' | 'failure' | null;
        showInstructionsModal: boolean;
        myDisplayName: string | undefined;
        visibleMessages: ChatMessage[];
        dmModel: string;
        streamingText: string;
        displayedSceneUrl: string | null | undefined;
        playerSlot: number;
        ownPendingLevelUp: PendingLevelUp | null;
        levelUpCeremonyActive: boolean;
        levelUpHpRollTotal: number | null;
        levelUpHpRolling: boolean;
        theater: TheaterView;
        onTheaterCollapsedChange: (collapsed: boolean) => void;
        onShowInstructions: () => void;
        onCloseInstructions: () => void;
        onConnectSession: () => void;
        onResetDmUi: () => void;
        onDismissCastError: () => void;
        onDismissBookkeepingError: () => void;
        onDismissSessionWorkerWarning: () => void;
        onDismissSceneImageError: () => void;
        onPause: () => void;
        onResume: () => void;
        onLeave: () => void;
        hasRematch?: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onFeedback: () => void;
        onSend: (
            text: string,
            kind: 'speech' | 'action' | 'ooc',
            movementIntent?: MovementIntent,
            oocIntent?: OocIntent
        ) => void;
        onLevelUpTakeAverage: () => void;
        onLevelUpRollHp: () => void;
        onLevelUpConfirmHpRoll: () => void;
        onLevelUpCommitAsi: (abilityAdd: Partial<Record<AbilityKey, number>>) => void;
        onLevelUpCommitSpells: (spells: Spell[]) => void;
    }

    let {
        game,
        scenarioTitle,
        dmPhase,
        dmError,
        tableConnected,
        sessionConnected,
        sessionConnectError,
        castError,
        bookkeepingError,
        sessionWorkerWarning,
        sceneImageError,
        isGameCompleted,
        displayOutcome,
        showInstructionsModal,
        myDisplayName,
        visibleMessages,
        dmModel,
        streamingText,
        displayedSceneUrl,
        playerSlot,
        ownPendingLevelUp,
        levelUpCeremonyActive,
        levelUpHpRollTotal,
        levelUpHpRolling,
        theater,
        onTheaterCollapsedChange,
        onShowInstructions,
        onCloseInstructions,
        onConnectSession,
        onResetDmUi,
        onDismissCastError,
        onDismissBookkeepingError,
        onDismissSessionWorkerWarning,
        onDismissSceneImageError,
        onPause,
        onResume,
        onLeave,
        hasRematch = false,
        rematchBusy = false,
        rematchError = null,
        onRematch,
        onJoinRematch,
        onFeedback,
        onSend,
        onLevelUpTakeAverage,
        onLevelUpRollHp,
        onLevelUpConfirmHpRoll,
        onLevelUpCommitAsi,
        onLevelUpCommitSpells
    }: Props = $props();

    const showSessionDevHints = shouldShowRoomConnectionDevHints();

    const ownSheet = $derived.by(() => {
        const key = resolveSheetKey(game.dnd.sheets, String(playerSlot));
        return key ? game.dnd.sheets[key] : undefined;
    });

    const currentLocationName = $derived.by(() => {
        const map = game.dnd.explorationMap;
        if (!map) return null;
        const roomId = map.positions[String(playerSlot)];
        if (!roomId) return null;
        return map.locations[roomId]?.label ?? null;
    });

    const otherPendingLevelUps = $derived.by(() => {
        const pending = game.dnd.pendingLevelUps;
        if (!pending) return [] as string[];
        return Object.entries(pending)
            .filter(([sheetId]) => sheetId !== String(playerSlot))
            .map(([sheetId]) => game.dnd.sheets[sheetId]?.name ?? `Player ${sheetId}`)
            .filter(Boolean);
    });

    const alerts = $derived.by((): PlayAlert[] => {
        const items: PlayAlert[] = [];
        if (dmPhase === 'error' && dmError) {
            items.push({
                id: 'dm',
                message: dmError,
                variant: 'error',
                onDismiss: onResetDmUi
            });
        }
        if (castError) {
            items.push({
                id: 'cast',
                message: castError,
                variant: 'info',
                onDismiss: onDismissCastError
            });
        }
        if (bookkeepingError) {
            items.push({
                id: 'bookkeeping',
                message: `Character sheet was not updated: ${bookkeepingError}`,
                variant: 'info',
                onDismiss: onDismissBookkeepingError
            });
        }
        if (sessionWorkerWarning) {
            items.push({
                id: 'session-worker',
                message: sessionWorkerWarning,
                variant: 'warn',
                role: 'status',
                onDismiss: onDismissSessionWorkerWarning
            });
        }
        if (sceneImageError) {
            items.push({
                id: 'scene-image',
                message: `Scene image: ${sceneImageError}`,
                variant: 'warn',
                role: 'status',
                onDismiss: onDismissSceneImageError
            });
        }
        return items;
    });
</script>

<main class="play-layout" data-testid="game-interface">
    {#if showInstructionsModal}
        <DndInstructionsModal isOpen={showInstructionsModal} userName={myDisplayName} onClose={onCloseInstructions} />
    {/if}
    {#if isGameCompleted && displayOutcome}
        <GameEndOverlay
            outcome={displayOutcome}
            {scenarioTitle}
            {onLeave}
            {hasRematch}
            {rematchBusy}
            {rematchError}
            {onRematch}
            {onJoinRematch}
        />
    {/if}
    {#if levelUpCeremonyActive && ownPendingLevelUp && ownSheet}
        <LevelUpCeremonyOverlay
            pending={ownPendingLevelUp}
            sheet={ownSheet}
            hpRollTotal={levelUpHpRollTotal}
            hpRolling={levelUpHpRolling}
            onTakeAverageHp={onLevelUpTakeAverage}
            onRollHp={onLevelUpRollHp}
            onConfirmHpRoll={onLevelUpConfirmHpRoll}
            onCommitAsi={onLevelUpCommitAsi}
            onCommitSpells={onLevelUpCommitSpells}
        />
    {:else if levelUpCeremonyActive && ownPendingLevelUp}
        <div class="level-up-overlay level-up-overlay--recover" role="alert">
            <div class="level-up-card">
                <h2 class="text-xl font-bold text-amber-100">Level-up ceremony</h2>
                <p class="mt-2 text-sm text-stone-300">
                    Your level-up is waiting, but character data has not synced yet. Reloading game state…
                </p>
                <Button class="mt-4" variant="primary" onclick={onConnectSession}>Retry sync</Button>
            </div>
        </div>
    {/if}
    <PlaySplitPane>
        {#snippet left()}
            <div class="left-col">
                <header class="top-bar">
                    <div class="top-bar-left">
                        <span class="top-bar-title">{scenarioTitle}</span>
                        <code class="top-bar-game-id">{game.gameId}</code>
                        <DMStatus phase={dmPhase} {dmError} connected={tableConnected} {sessionConnected} />
                    </div>
                    <div class="top-bar-right">
                        <PauseControls
                            status={game.status}
                            {onPause}
                            {onResume}
                            onHelp={onShowInstructions}
                            onQuit={onLeave}
                        />
                        <FeedbackButton onclick={onFeedback} />
                    </div>
                </header>
                {#if sessionConnectError && !sessionConnected}
                    <p class="session-warn">
                        Live DM connection unavailable ({sessionConnectError}). Chat and actions will not reach the game
                        master until this is fixed.
                        {#if showSessionDevHints}
                            From the repo root run
                            <code>npm run dev:depths-session</code> (port 8788), then
                        {/if}
                        <Button variant="ghost" size="sm" onclick={onConnectSession}>Retry DM connection</Button>
                    </p>
                {/if}
                {#each alerts as alert (alert.id)}
                    <div class="alerts-row">
                        <DismissibleAlert
                            message={alert.message}
                            variant={alert.variant}
                            role={alert.role}
                            onDismiss={alert.onDismiss}
                        />
                    </div>
                {/each}
                {#if otherPendingLevelUps.length > 0}
                    <p class="level-up-banner">
                        {otherPendingLevelUps.join(', ')}
                        {otherPendingLevelUps.length === 1 ? 'is' : 'are'} completing a level-up ceremony.
                    </p>
                {/if}
                <ChatPanel
                    messages={visibleMessages}
                    players={game.players}
                    {dmModel}
                    {streamingText}
                    disabled={game.status !== 'ACTIVE' || isGameCompleted || levelUpCeremonyActive}
                    {onSend}
                />
                <DiceTheater
                    {game}
                    {playerSlot}
                    batches={theater.batches}
                    revealCount={theater.revealCount}
                    collapsed={theater.collapsed}
                    animating={theater.animating}
                    onToggleCollapsed={onTheaterCollapsedChange}
                />
            </div>
        {/snippet}
        {#snippet right()}
            <aside class="play-aside">
                <section class="play-aside-visuals">
                    <SceneImage url={displayedSceneUrl} locationName={currentLocationName} />
                    <ExplorationMap
                        {game}
                        {playerSlot}
                        onExit={(exit: RoomExitView) => {
                            const intent = movementIntentForRoomExit(exit);
                            if (!intent || !exit.direction) return;
                            void onSend(actionTextForRoomExit(exit.direction, exit.label), 'action', intent);
                        }}
                        onTransition={(transition: LevelTransitionExitView) => {
                            void onSend(transition.actionText, 'action', movementIntentForLevelTransition(transition));
                        }}
                    />
                </section>
                <section class="play-aside-party">
                    <PartyGroupStatus {game} {playerSlot} />
                    <PartySheets sheets={game.dnd.sheets} ownSlot={playerSlot} />
                    <ScenarioObjectives {game} />
                </section>
            </aside>
        {/snippet}
    </PlaySplitPane>
</main>

<style>
    .play-layout {
        position: fixed;
        inset: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        background: #05090f;
        font-family:
            system-ui,
            -apple-system,
            BlinkMacSystemFont,
            'Segoe UI',
            sans-serif;
        color: #e2e8f0;
        line-height: 1.5;
    }

    .top-bar {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        background: #030712;
        border-bottom: 1px solid #0d1526;
        padding: 0.5rem 1rem;
    }

    .top-bar-left {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        min-width: 0;
        flex: 1;
    }

    .top-bar-title {
        font-size: 0.85rem;
        font-weight: 800;
        color: #f8fafc;
        letter-spacing: 0.01em;
        white-space: nowrap;
    }

    .top-bar-game-id {
        font-size: 0.6rem;
        color: #64748b;
        font-family: monospace;
        background: rgba(96, 165, 250, 0.06);
        border: 1px solid rgba(96, 165, 250, 0.15);
        padding: 2px 6px;
        border-radius: 3px;
        white-space: nowrap;
    }

    .top-bar-right {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex-shrink: 0;
    }

    .alerts-row {
        flex-shrink: 0;
        padding: 0.35rem 1rem 0;
    }

    .left-col {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        min-width: 0;
        gap: 0;
    }

    .play-aside {
        display: flex;
        flex: 1 1 0;
        flex-direction: column;
        gap: 0;
        min-height: 0;
        min-width: 0;
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior: contain;
        background: #05090f;
    }

    .play-aside-visuals,
    .play-aside-party {
        display: flex;
        flex-direction: column;
        gap: 0;
        flex-shrink: 0;
    }

    .session-warn {
        margin: 0;
        padding: 0.5rem 1rem;
        border-bottom: 1px solid #b45309;
        background: rgba(180, 83, 9, 0.15);
        color: #fcd34d;
        font-size: 0.8rem;
        line-height: 1.45;
        flex-shrink: 0;
    }

    .session-warn code {
        font-size: 0.8em;
    }

    .level-up-banner {
        margin: 0;
        padding: 0.4rem 1rem;
        border-bottom: 1px solid rgba(217, 119, 6, 0.4);
        background: rgba(68, 32, 6, 0.25);
        color: rgb(253, 230, 138);
        font-size: 0.8rem;
        flex-shrink: 0;
    }

    .level-up-overlay {
        position: fixed;
        inset: 0;
        z-index: 55;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 2rem 1rem;
        background: rgb(0 0 0 / 0.45);
        pointer-events: auto;
    }

    .level-up-card {
        max-width: 32rem;
        width: 100%;
        padding: 1.5rem;
        border-radius: 0.5rem;
        border: 2px solid rgb(217 119 6 / 0.9);
        box-shadow:
            0 0 0 1px rgb(251 191 36 / 0.25),
            0 12px 40px rgb(0 0 0 / 0.45);
        background: rgb(41 37 36 / 0.98);
    }
</style>
