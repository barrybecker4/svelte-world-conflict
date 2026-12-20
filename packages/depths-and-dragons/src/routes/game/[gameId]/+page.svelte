<script lang="ts">
    import { page } from '$app/state';
    import { FeedbackDialog } from 'shared-ui';
    import GameLoadingView from '#lib/components/session/GameLoadingView.svelte';
    import GameErrorView from '#lib/components/session/GameErrorView.svelte';
    import GamePickPlayerView from '#lib/components/session/GamePickPlayerView.svelte';
    import GameWaitingView from '#lib/components/session/GameWaitingView.svelte';
    import GamePlayingView from '#lib/components/session/GamePlayingView.svelte';
    import { useGamePageSession } from '#lib/client/composables/useGamePageSession.svelte';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { VERSION } from '#lib/version.js';

    const gameId = $derived(page.params.gameId as string);
    const session = useGamePageSession(() => gameId);
</script>

{#if session.uiPhase === 'loading'}
    <GameLoadingView />
{:else if session.uiPhase === 'error'}
    <GameErrorView message={session.loadError} />
{:else if session.uiPhase === 'pickPlayer' && session.game}
    <GamePickPlayerView
        game={session.game}
        {gameId}
        scenarioTitle={session.scenarioTitle}
        availableSlots={session.availableRejoinSlots}
        onSelect={session.handleReclaimSlot}
    />
{:else if session.uiPhase === 'waiting' && session.game}
    <GameWaitingView
        game={session.game}
        {gameId}
        scenarioTitle={session.scenarioTitle}
        onGameStarted={() => void session.loadGame()}
        onGameLeft={() => session.leaveToHome()}
    />
{:else if session.uiPhase === 'playing' && session.game}
    <GamePlayingView
        game={session.game}
        scenarioTitle={session.scenarioTitle}
        dmPhase={session.dmPhase}
        dmError={session.dmError}
        tableConnected={session.tableConnected}
        sessionConnected={session.sessionConnected}
        sessionConnectError={session.sessionConnectError}
        castError={session.castError}
        bookkeepingError={session.bookkeepingError}
        sessionWorkerWarning={session.sessionWorkerWarning}
        sceneImageError={session.sceneImageError}
        isGameCompleted={session.isGameCompleted}
        displayOutcome={session.displayOutcome}
        showInstructionsModal={session.showInstructionsModal}
        myDisplayName={session.myDisplayName}
        visibleMessages={session.visibleMessages}
        dmModel={session.dmModel}
        streamingText={session.streamingText}
        displayedSceneUrl={session.displayedSceneUrl}
        playerSlot={session.playerSlot}
        ownPendingLevelUp={session.ownPendingLevelUp}
        levelUpCeremonyActive={session.levelUpCeremonyActive}
        levelUpHpRollTotal={session.levelUpHpRollTotal}
        levelUpHpRolling={session.levelUpHpRolling}
        theater={session.theater}
        onTheaterCollapsedChange={collapsed => (session.theaterCollapsed = collapsed)}
        onShowInstructions={() => (session.showInstructionsModal = true)}
        onCloseInstructions={() => (session.showInstructionsModal = false)}
        onConnectSession={() => void session.connectSession()}
        onResetDmUi={session.resetDmUi}
        onDismissCastError={session.dismissCastError}
        onDismissBookkeepingError={session.dismissBookkeepingError}
        onDismissSessionWorkerWarning={session.dismissSessionWorkerWarning}
        onDismissSceneImageError={session.dismissSceneImageError}
        onPause={() => void session.handlePause()}
        onResume={() => void session.handleResume()}
        onLeave={session.leaveToHome}
        hasRematch={!!session.game?.rematchGameId}
        rematchBusy={session.rematchBusy}
        rematchError={session.rematchError}
        onRematch={() => void session.handleRematch()}
        onJoinRematch={session.game?.rematchGameId ? () => void session.handleJoinRematch() : undefined}
        onFeedback={() => (session.showFeedbackDialog = true)}
        onSend={session.handleSend}
        onLevelUpTakeAverage={() => void session.handleLevelUpTakeAverage()}
        onLevelUpRollHp={() => void session.handleLevelUpRollHp()}
        onLevelUpConfirmHpRoll={() => void session.handleLevelUpConfirmHpRoll()}
        onLevelUpCommitAsi={abilityAdd => void session.handleLevelUpCommitAsi(abilityAdd)}
        onLevelUpCommitSpells={spells => void session.handleLevelUpCommitSpells(spells)}
    />
{/if}

{#if session.uiPhase === 'waiting' || session.uiPhase === 'playing'}
    <FeedbackDialog
        isOpen={session.showFeedbackDialog}
        gameName={GAME_TITLE}
        gameVersion={VERSION}
        playerName={session.feedbackPlayerName}
        onclose={() => (session.showFeedbackDialog = false)}
    />
{/if}
