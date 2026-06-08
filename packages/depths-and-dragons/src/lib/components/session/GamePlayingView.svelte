<script lang="ts">
    import { Button, FeedbackButton } from 'shared-ui';
    import ChatPanel from '$lib/components/chat/ChatPanel.svelte';
    import PartySheets from '$lib/components/party/PartySheets.svelte';
    import SceneImage from '$lib/components/scene/SceneImage.svelte';
    import DMStatus from '$lib/components/session/DMStatus.svelte';
    import DismissibleAlert from '$lib/components/shared/DismissibleAlert.svelte';
    import DndInstructionsModal from '$lib/components/modals/DndInstructionsModal.svelte';
    import PauseControls from '$lib/components/session/PauseControls.svelte';
    import PartyGroupStatus from '$lib/components/party/PartyGroupStatus.svelte';
    import ScenarioObjectives from '$lib/components/scenario/ScenarioObjectives.svelte';
    import GameEndOverlay from '$lib/components/session/GameEndOverlay.svelte';
    import LevelUpCeremonyOverlay from '$lib/components/levelUp/LevelUpCeremonyOverlay.svelte';
    import ExplorationMap from '$lib/components/exploration/ExplorationMap.svelte';
    import PlaySplitPane from '$lib/components/session/PlaySplitPane.svelte';
    import DiceTheater from '$lib/components/dice/DiceTheater.svelte';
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
    import type { DmPhase } from '$lib/client/dmPhase';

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
        onFeedback,
        onSend,
        onLevelUpTakeAverage,
        onLevelUpRollHp,
        onLevelUpConfirmHpRoll,
        onLevelUpCommitAsi,
        onLevelUpCommitSpells
    }: Props = $props();

    const ownSheet = $derived(game.dnd.sheets[String(playerSlot)]);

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

<main class="play-layout mx-auto flex w-full max-w-none flex-col gap-3 overflow-hidden p-4 box-border" data-testid="game-interface">
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h1 class="text-lg font-bold text-amber-100">{scenarioTitle} · {game.gameId}</h1>
        <DMStatus
            phase={dmPhase}
            {dmError}
            connected={tableConnected}
            {sessionConnected}
        />
        <div class="flex flex-wrap items-center gap-2">
            <PauseControls
                status={game.status}
                onPause={onPause}
                onResume={onResume}
                onHelp={onShowInstructions}
                onQuit={onLeave}
            />
            <FeedbackButton onclick={onFeedback} />
        </div>
    </header>
    {#if showInstructionsModal}
        <DndInstructionsModal
            isOpen={showInstructionsModal}
            userName={myDisplayName}
            onClose={onCloseInstructions}
        />
    {/if}
    {#if sessionConnectError && !sessionConnected}
        <p class="session-warn shrink-0">
            Live DM connection unavailable ({sessionConnectError}). Chat and actions will not reach the
            game master until this is fixed. From the repo root run
            <code>npm run dev:depths-session</code> (port 8788), then
            <Button variant="ghost" size="sm" onclick={onConnectSession}>Retry DM connection</Button>
        </p>
    {/if}
    {#each alerts as alert (alert.id)}
        <DismissibleAlert
            message={alert.message}
            variant={alert.variant}
            role={alert.role}
            onDismiss={alert.onDismiss}
        />
    {/each}

    {#if otherPendingLevelUps.length > 0}
        <p class="level-up-banner shrink-0">
            {otherPendingLevelUps.join(', ')} {otherPendingLevelUps.length === 1 ? 'is' : 'are'} completing a
            level-up ceremony.
        </p>
    {/if}

    {#if isGameCompleted && displayOutcome}
        <GameEndOverlay outcome={displayOutcome} {scenarioTitle} onLeave={onLeave} />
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
    {/if}
    <PlaySplitPane>
        {#snippet left()}
            <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
                <ChatPanel
                    messages={visibleMessages}
                    players={game.players}
                    {dmModel}
                    {streamingText}
                    disabled={game.status !== 'ACTIVE' || isGameCompleted || levelUpCeremonyActive}
                    onSend={onSend}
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
                    <SceneImage url={displayedSceneUrl} />
                    <ExplorationMap
                        {game}
                        {playerSlot}
                        onExit={(exit: RoomExitView) => {
                            const intent = movementIntentForRoomExit(exit);
                            if (!intent || !exit.direction) return;
                            void onSend(
                                actionTextForRoomExit(exit.direction, exit.label),
                                'action',
                                intent
                            );
                        }}
                        onTransition={(transition: LevelTransitionExitView) => {
                            void onSend(
                                transition.actionText,
                                'action',
                                movementIntentForLevelTransition(transition)
                            );
                        }}
                    />
                </section>
                <section class="play-aside-party">
                    <div class="mb-3">
                        <PartyGroupStatus {game} {playerSlot} />
                    </div>
                    <PartySheets sheets={game.dnd.sheets} ownSlot={playerSlot} />
                    <div class="mt-3">
                        <ScenarioObjectives {game} />
                    </div>
                </section>
            </aside>
        {/snippet}
    </PlaySplitPane>
</main>

<style>
    .play-layout {
        position: fixed;
        inset: 0;
        overflow: hidden;
    }
    .play-aside {
        display: flex;
        flex: 1 1 0;
        flex-direction: column;
        gap: 0.75rem;
        min-height: 0;
        min-width: 0;
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior: contain;
    }
    .play-aside-visuals,
    .play-aside-party {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        flex-shrink: 0;
    }
    .session-warn {
        margin: 0;
        padding: 0.6rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #b45309;
        background: rgba(180, 83, 9, 0.15);
        color: #fcd34d;
        font-size: 0.85rem;
        line-height: 1.45;
    }
    .session-warn code {
        font-size: 0.8em;
    }
    .level-up-banner {
        margin: 0;
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid rgb(217 119 6 / 0.5);
        background: rgb(68 32 6 / 0.25);
        color: rgb(253 230 138);
        font-size: 0.85rem;
    }
</style>
