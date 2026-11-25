<script lang="ts">
    import {
        Button,
        CollapsibleSidePanel,
        GameInstructionsModal,
        ConfirmationModal
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '#lib/content/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import ResultDialog from '#lib/components/result/ResultDialog.svelte';
    import GuesserNav from '#lib/components/play-nav/GuesserNav.svelte';
    import MasterPlayPanel from '#lib/components/play/MasterPlayPanel.svelte';
    import GuesserPlayPanel from '#lib/components/play/GuesserPlayPanel.svelte';
    import type { ColorIndex, GameRecord, GuesserBoard } from '#lib/game/types.js';

    let {
        game,
        phase,
        isMaster,
        meName,
        myBoard,
        focusedSlot = $bindable<number | null>(null),
        guessDraft = $bindable<(ColorIndex | null)[]>([]),
        lockNotice,
        wsConnected,
        wsConnecting = false,
        busy,
        now,
        celebrateCrack,
        winnerName,
        outcomeShow,
        outcomeLocalWon,
        error,
        canResign,
        showInstructions = $bindable(false),
        showResignConfirm = $bindable(false),
        onLock,
        onGuess,
        onScore,
        onRematch,
        onHome,
        onCloseResult,
        onConfirmResign
    }: {
        game: GameRecord;
        phase: 'playing' | 'completed';
        isMaster: boolean;
        meName: string;
        myBoard: GuesserBoard | null;
        focusedSlot: number | null;
        guessDraft: (ColorIndex | null)[];
        lockNotice: string | null;
        wsConnected: boolean;
        wsConnecting?: boolean;
        busy: boolean;
        now: number;
        celebrateCrack: boolean;
        winnerName: string;
        outcomeShow: boolean;
        outcomeLocalWon: boolean;
        error: string | null;
        canResign: boolean;
        showInstructions: boolean;
        showResignConfirm: boolean;
        onLock: (pegs: ColorIndex[]) => void;
        onGuess: (pegs: ColorIndex[]) => void;
        onScore: (guesserSlot: number) => void;
        onRematch: () => void;
        onHome: () => void;
        onCloseResult: () => void;
        onConfirmResign: () => void;
    } = $props();

    let sidePanelOpen = $state(false);
    const rematchWaiting = $derived(phase === 'completed' && Boolean(game.rematchGameId));
</script>

<div class="game-interface" data-testid="game-play">
    <CollapsibleSidePanel bind:open={sidePanelOpen} panelWidth="13.25rem" mainClass="cc-game-main">
        {#snippet panel()}
            <GuesserNav
                {game}
                headline={isMaster ? 'Master' : 'Guesser'}
                playerCount={game.players.filter(p => p.name).length}
                maxPlayers={game.players.length}
                isConnected={wsConnected}
                isConnecting={wsConnecting}
                showSecretStatus={!isMaster}
                secretLocked={game.codeCracker.secretLocked}
                secret={game.codeCracker.secret}
                {focusedSlot}
                clickable={isMaster}
                playerName={meName}
                onFocus={slot => (focusedSlot = slot)}
                onShowInstructions={() => {
                    sidePanelOpen = false;
                    showInstructions = true;
                }}
                onResign={canResign
                    ? () => {
                          sidePanelOpen = false;
                          showResignConfirm = true;
                      }
                    : undefined}
            />
        {/snippet}
        {#snippet main()}
            <div class="main-column">
                {#if lockNotice}
                    <div class="notice" role="status" data-testid="lock-notice">{lockNotice}</div>
                {/if}

                {#if isMaster}
                    <MasterPlayPanel
                        {game}
                        {focusedSlot}
                        {busy}
                        {now}
                        {celebrateCrack}
                        onFocus={slot => (focusedSlot = slot)}
                        {onLock}
                        onAutoScore={onScore}
                    />
                {:else}
                    <GuesserPlayPanel
                        {game}
                        {phase}
                        {myBoard}
                        {guessDraft}
                        {busy}
                        {now}
                        {celebrateCrack}
                        {winnerName}
                        onPegsChange={v => (guessDraft = v)}
                        onSubmit={onGuess}
                    />
                {/if}

                {#if phase === 'completed' && !outcomeShow}
                    <div class="footer">
                        {#if rematchWaiting}
                            <p class="rematch-invite" role="status" data-testid="rematch-invite">
                                A rematch is waiting. Click Rematch to join it.
                            </p>
                        {/if}
                        <Button variant="primary" onclick={onRematch} disabled={busy} data-testid="rematch">
                            Rematch
                        </Button>
                        <Button variant="ghost" onclick={onHome}>Home</Button>
                    </div>
                {/if}
                {#if outcomeShow}
                    <ResultDialog
                        localWon={outcomeLocalWon}
                        {isMaster}
                        {winnerName}
                        secret={game.codeCracker.secret}
                        {rematchWaiting}
                        {busy}
                        {onRematch}
                        {onHome}
                        onClose={onCloseResult}
                    />
                {/if}
                {#if error}<p class="err">{error}</p>{/if}
            </div>
        {/snippet}
    </CollapsibleSidePanel>
</div>

{#if showInstructions}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Code Cracker"
        subtitle="One Master. Many Guessers."
        userName={meName || undefined}
        version={VERSION}
        oncomplete={() => (showInstructions = false)}
        onclose={() => (showInstructions = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirm}
    title="Resign?"
    message={isMaster
        ? 'Are you sure you want to resign? The match will end with no winner.'
        : 'Are you sure you want to resign? You will be eliminated from this match.'}
    confirmText="Resign"
    cancelText="Cancel"
    variant="danger"
    onconfirm={onConfirmResign}
    oncancel={() => (showResignConfirm = false)}
/>

<style>
    .game-interface {
        width: 100%;
        height: 100dvh;
        overflow: hidden;
        background: #09090b;
    }
    .game-interface :global(.cc-game-main) {
        display: flex;
        flex-direction: column;
        min-height: 0;
        min-width: 0;
        height: 100%;
        overflow: hidden;
        background: rgb(15 23 42 / 0.35);
    }
    /* Below 1024px the side-panel toggle is position: fixed at the top-left; keep content clear of it. */
    @media (max-width: 1024px) {
        .game-interface :global(.cc-game-main) {
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }
    .main-column {
        position: relative;
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
        min-width: 0;
        overflow: hidden;
    }
    .notice {
        /* Overlay so the banner never shifts the peg row under the pointer (#414). */
        position: absolute;
        left: 50%;
        bottom: 1rem;
        transform: translateX(-50%);
        z-index: 20;
        max-width: calc(100% - 1.5rem);
        pointer-events: none;
        background: rgb(20 83 45 / 0.95);
        border: 1px solid rgb(34 197 94 / 0.6);
        padding: 0.5rem 0.75rem;
        border-radius: 0.4rem;
        color: #86efac;
        box-shadow: 0 4px 12px rgb(0 0 0 / 0.4);
    }
    .err {
        color: #f87171;
        padding: 0.5rem 0.75rem;
    }
    .rematch-invite {
        flex-basis: 100%;
        margin: 0;
        color: #fbbf24;
        font-weight: 600;
    }
    .footer {
        flex-wrap: wrap;
        display: flex;
        gap: 0.75rem;
        padding: 0.75rem;
        flex-shrink: 0;
    }
</style>
