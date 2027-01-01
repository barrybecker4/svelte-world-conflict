// Layout
export { default as AppRootLayout } from './components/layout/AppRootLayout.svelte';
export { default as CollapsibleSidePanel } from './components/layout/CollapsibleSidePanel.svelte';

// UI Components
export { default as Button } from './components/ui/Button.svelte';
export { default as CopyToClipboardButton } from './components/ui/CopyToClipboardButton.svelte';
export { default as IconButton } from './components/ui/IconButton.svelte';
export { default as NameInput } from './components/ui/NameInput.svelte';
export { default as BackToGamesLink } from './components/ui/BackToGamesLink.svelte';
export { default as SourceCodeLink } from './components/ui/SourceCodeLink.svelte';
export { GAMES_LANDING_URL, SOURCE_REPO_URL } from './constants/urls';
export { default as TruncatedName } from './components/ui/TruncatedName.svelte';
export { default as Modal } from './components/ui/Modal.svelte';
export { default as Panel } from './components/ui/Panel.svelte';
export { default as Accordion } from './components/ui/Accordion.svelte';
export { default as AccordionItem } from './components/ui/AccordionItem.svelte';
export { default as Section } from './components/ui/Section.svelte';
export { default as Spinner } from './components/ui/Spinner.svelte';
export { default as LoadingState } from './components/ui/LoadingState.svelte';
export { default as ConnectionStatus } from './components/ui/ConnectionStatus.svelte';
export { default as ConnectionError } from './components/ui/ConnectionError.svelte';
export { default as StatDisplay } from './components/ui/StatDisplay.svelte';
export { default as Tooltip } from './components/ui/Tooltip.svelte';
export { default as CurrencyAmount } from './components/ui/CurrencyAmount.svelte';
export { default as MetricTooltip } from './components/ui/MetricTooltip.svelte';
export { default as ComparisonValueTooltip } from './components/ui/ComparisonValueTooltip.svelte';
export { default as CashAmountSlider } from './components/ui/CashAmountSlider.svelte';
export { default as AdBanner } from './components/ui/AdBanner.svelte';
export { default as InstallBanner } from './components/ui/InstallBanner.svelte';
export { default as FloatingTextMessage } from './components/ui/FloatingTextMessage.svelte';
export { default as DiceDisplay } from './components/ui/DiceDisplay.svelte';
export { default as FeedbackButton } from './components/ui/FeedbackButton.svelte';
export { default as TurnBanner } from './components/ui/TurnBanner.svelte';
export { default as ToastContainer } from './components/ui/ToastContainer.svelte';
export { toast, toastStore } from './stores/toast';
export type { ToastOptions, ToastVariant, ToastItem, ToastType } from './stores/toast';

// Charts
export { default as LineChart } from './components/charts/LineChart.svelte';
export { default as PieChart } from './components/charts/PieChart.svelte';
export { default as StackedBarChart } from './components/charts/StackedBarChart.svelte';
export { default as ChartsGrid } from './components/charts/ChartsGrid.svelte';
export { default as PlayerHistoryTable } from './components/charts/PlayerHistoryTable.svelte';

// Audio
export { default as AudioButton } from './components/audio/AudioButton.svelte';

// Auth
export { default as LoginForm } from './components/auth/LoginForm.svelte';
export { default as AccountPanel } from './components/auth/AccountPanel.svelte';
export { default as HostSignInPrompt } from './components/auth/HostSignInPrompt.svelte';
export { default as PlatformAuthChip } from './components/auth/PlatformAuthChip.svelte';

// Modals
export { default as SoundTestModal } from './components/modals/SoundTestModal.svelte';
export { default as GameInstructionsModal } from './components/modals/GameInstructionsModal.svelte';
export { default as FeedbackDialog } from './components/modals/FeedbackDialog.svelte';
export { default as HistoricalStatsModal } from './components/modals/HistoricalStatsModal.svelte';
export { default as ConfirmationModal } from './components/modals/ConfirmationModal.svelte';

// Rematch
export { default as RematchActions } from './components/rematch/RematchActions.svelte';
export {
    useRematchNavigation,
    enterRematchGame,
    REMATCH_WAITING_TEXT,
    buildRematchWaitingText
} from './composables/useRematchNavigation.svelte';
export type { EnterRematchGameOptions, UseRematchNavigationOptions } from './composables/useRematchNavigation.svelte';

// Composables
export { useDraggableModal } from './composables/useDraggableModal.svelte';
export { DRAGGABLE_MODALS_CONTEXT } from './composables/draggableModalContext';
export { useLobbyHomePage, type LobbyHomeView, type LobbyGamesManager } from './composables/useLobbyHomePage.svelte';
export { useNamedSeatGameRoom } from './composables/useNamedSeatGameRoom.svelte';
export { useLobbyWebSocket } from './composables/useLobbyWebSocket';
export { useWaitingRoomSync } from './composables/useWaitingRoomSync';
export type { WaitingRoomPollMode, UseWaitingRoomSyncOptions } from './composables/useWaitingRoomSync';
export { namedSeatSyncPollMode } from './composables/namedSeatSyncPollMode';
export { useLoadSeqGuard } from './composables/useLoadSeqGuard.svelte';
export { applyLobbyUpdate, applyLobbyUpdateToStore } from './lobby/applyLobbyUpdate';
export type { ApplyLobbyUpdateContext } from './lobby/applyLobbyUpdate';
export type { LobbyGameRow, LobbyGamesManagerLike } from './lobby/types';
export { OpenGamesManager, simpleHostSlotInfo, hostSlotAwareSlotInfo } from './lobby/createOpenGamesManager';
export type { OpenGamesManagerDeps } from './lobby/createOpenGamesManager';
export { useAudio, type AudioState } from './composables/useAudio';

// Home Components
export { default as HomeRoomCodeJoin } from './components/home/HomeRoomCodeJoin.svelte';
export { default as Home } from './components/home/Home.svelte';

// Play windows
export { default as PlayWindowBanner } from './components/playWindows/PlayWindowBanner.svelte';

// Lobby Components
export { default as Lobby } from './components/lobby/Lobby.svelte';
export { default as OpenGameRow } from './components/lobby/OpenGameRow.svelte';
export { default as EditablePlayerName } from './components/lobby/EditablePlayerName.svelte';

// Waiting Room Components
export { default as PlayerSlotCard } from './components/waitingRoom/PlayerSlotCard.svelte';
export { default as WaitingRoomStatusMessage } from './components/waitingRoom/WaitingRoomStatusMessage.svelte';
export { default as GameInfoHeader } from './components/waitingRoom/GameInfoHeader.svelte';
export { default as InviteLinkButton } from './components/waitingRoom/InviteLinkButton.svelte';
export { default as RoomInvitePanel } from './components/waitingRoom/RoomInvitePanel.svelte';
export { default as QrCode } from './components/waitingRoom/QrCode.svelte';
export { default as WaitingRoomShell } from './components/waitingRoom/WaitingRoomShell.svelte';
export { createPendingSlotInfoBuilder } from './waitingRoom/createPendingSlotInfoBuilder';
export { toNamedSeatPending, type NamedSeatPlayer, type NamedSeatRecord } from './waitingRoom/toNamedSeatPending';
export {
    createNamedSeatWaitingAdapter,
    type CreateNamedSeatWaitingAdapterOptions,
    type NamedSeatWaitingGame
} from './waitingRoom/createNamedSeatWaitingAdapter';
export type {
    PendingGameLike,
    ShellPlayerSlotInfo,
    WaitingRoomAdapter,
    WaitingRoomCopy,
    WaitingRoomCreatorRecord,
    WaitingRoomGamePort,
    WaitingRoomSeatStorage,
    WaitingRoomSettingsLine,
    WaitingRoomSlotBuilder,
    WaitingRoomSlotContext,
    JoinGameResult
} from './waitingRoom/types';

// Utils
export * from './utils/currencyScaleTooltip';
export * from './utils/satoshiUnitTooltip';
export * from './utils/slotUtils';
export { pluralize } from './utils/pluralize';
export { getLobbySlotInfo } from './utils/lobbySlotInfo';
export { getWaitingRoomSlotInfo, type WaitingRoomSlotInfo } from './utils/waitingRoomSlotInfo';
export * from './utils/browserDetection';
export * from './utils/installBanner';
export * from './utils/captureGameScreenshot';
export * from './utils/connectionLabel';
export {
    getRoomConnectionErrorCopy,
    shouldShowRoomConnectionDevHints,
    type RoomConnectionErrorCopy,
    type RoomConnectionWorkerConfig
} from './utils/roomConnectionErrorCopy';
export * from './utils/gameInfo';
export * from './utils/gameId';
export * from './utils/roomCode';
export { buildRoomInviteUrl, buildGameInviteUrl } from './utils/inviteLink';
export { playPath, rerouteRoom } from './utils/playPath';
export { findRoom, loadRoomEntry } from './utils/roomNavigation';
export { LOBBY_HOME_PATH, shouldOpenLobbyView } from './utils/lobbyHome';
export * from './utils/playerHistory';
export {
    isGenericPlayerLabel,
    resolveLobbyPlayerName,
    withCreatorPlayerName,
    type LobbyPlayerNameResolution
} from './utils/lobbyPlayerName';

// Types
export type {
    AccountEntitlement,
    AccountUser,
    AudioSystem,
    ComparisonTooltipRow,
    Dataset,
    PlayerHistoryRow,
    SoundItem,
    StackedBarDataset,
    TutorialCard,
    TurnBannerPlayer,
    VerticalChartMarker
} from './types';
