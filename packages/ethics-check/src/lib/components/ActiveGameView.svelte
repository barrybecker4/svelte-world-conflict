<script lang="ts">
    import type { Snippet } from 'svelte';
    import { Accordion, AccordionItem } from 'shared-ui';
    import ActionButton from './ActionButton.svelte';
    import AnswerControls from './AnswerControls.svelte';
    import AskPanel from './AskPanel.svelte';
    import ChallengeControls from './ChallengeControls.svelte';
    import DilemmaCard from './DilemmaCard.svelte';
    import HandPanel from './HandPanel.svelte';
    import StatementForm from './StatementForm.svelte';
    import TurnHeader from './TurnHeader.svelte';
    import { getDilemmaById } from '#lib/core/dilemmaBank.js';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import { attentionCueFromState, nextAttentionCue, type AttentionCueKind } from '#lib/game/attentionCue.js';
    import { cardMotionFromHands, resolvedTurnSnapshot, type CardMotion } from '#lib/game/cardMotion.js';
    import { playUiFromGameState } from '#lib/game/playUi.js';
    import { replyLabel } from '#lib/game/replyLabel.js';
    import { turnHeadline } from '#lib/game/turnHeadline.js';
    import type { GameRecord } from '#lib/game/types.js';
    import { GameApiClient } from '#lib/GameApiClient.js';

    const DISCARD_MS = 720;
    const DRAW_MS = 640;

    interface Props {
        game: GameRecord;
        mySlot: number;
        onUpdated: (game: GameRecord) => void;
        onShowSummary?: () => void;
        footer?: Snippet;
    }

    let { game, mySlot, onUpdated, onShowSummary, footer }: Props = $props();

    let busy = $state(false);
    let error = $state<string | null>(null);
    let turnLogOpen = $state<string | null>(null);
    let motionPhase = $state<'idle' | 'discard' | 'draw'>('idle');
    let motion = $state<CardMotion | null>(null);
    let heldHand = $state<string[] | null>(null);
    let seenResolvedKey = $state<string | null>(null);
    let previousHand = $state<string[]>([]);
    let hydratedMotion = $state(false);
    let motionTimers: ReturnType<typeof setTimeout>[] = [];
    let lastAttentionCueKey: string | null = null;
    let pendingAttentionPlay: AttentionCueKind | null = null;
    let now = $state(Date.now());
    let gameBody = $state<HTMLElement>();

    const cs = $derived(game.ethicsState);
    const active = $derived(cs.active);
    const phase = $derived(cs.phase);
    const myHand = $derived(Array.isArray(cs.hands[String(mySlot)]) ? (cs.hands[String(mySlot)] as string[]) : []);
    const myReply = $derived(cs.replies[String(mySlot)]);
    const canAsk = $derived(phase === 'ASK' && cs.askingSlot === mySlot);
    const otherPlayers = $derived(game.players.filter(p => p.name.trim() && p.slotIndex !== mySlot));
    const resolvedTurn = $derived(resolvedTurnSnapshot(cs));
    const motionActive = $derived(motionPhase !== 'idle');
    const displayedHand = $derived(heldHand ?? myHand);
    const turnLogTitle = $derived(cs.turnLog.length > 0 ? `Turn log (${cs.turnLog.length})` : 'Turn log');
    const shownPrompt = $derived(active?.promptText ?? resolvedTurn?.prompt ?? dilemmaPrompt(active?.dilemmaId ?? ''));
    const challengeTimerActive = $derived(phase === 'CHALLENGE_WINDOW' && cs.phaseEndsAt > 0);
    const challengeSecondsLeft = $derived(
        challengeTimerActive ? Math.max(0, Math.ceil((cs.phaseEndsAt - now) / 1000)) : 0
    );

    $effect(() => {
        if (!challengeTimerActive) return;
        const id = setInterval(() => {
            now = Date.now();
        }, 250);
        return () => clearInterval(id);
    });

    $effect(() => {
        void audioSystem.initializeAudio().then(() => playPendingAttentionCue());
    });

    function playPendingAttentionCue() {
        if (!pendingAttentionPlay) return;
        if (!audioSystem.getIsEnabled()) {
            pendingAttentionPlay = null;
            return;
        }
        if (!audioSystem.isAudioEnabled()) return;
        const sound = pendingAttentionPlay === 'ask' ? SOUNDS.YOUR_TURN : SOUNDS.QUESTION;
        pendingAttentionPlay = null;
        playSoundSafe(audioSystem, sound);
    }

    $effect(() => {
        const cue = attentionCueFromState(cs, mySlot);
        const next = nextAttentionCue(lastAttentionCueKey, cue);
        lastAttentionCueKey = next.lastKey;
        if (next.play) pendingAttentionPlay = next.play;
        else if (!cue) pendingAttentionPlay = null;
        playPendingAttentionCue();
    });

    $effect(() => {
        const retry = () => {
            void audioSystem.initializeAudio().then(() => playPendingAttentionCue());
        };
        window.addEventListener('pointerup', retry);
        window.addEventListener('keydown', retry);
        return () => {
            window.removeEventListener('pointerup', retry);
            window.removeEventListener('keydown', retry);
        };
    });

    $effect(() => {
        const handNow = myHand;
        const resolved = resolvedTurn;
        if (!hydratedMotion) {
            hydratedMotion = true;
            previousHand = [...handNow];
            seenResolvedKey = resolved?.key ?? null;
            return;
        }
        if (resolved && resolved.key !== seenResolvedKey) {
            seenResolvedKey = resolved.key;
            startCardMotion(resolved, previousHand, handNow);
        }
        if (!motionActive) {
            previousHand = [...handNow];
        }
    });

    $effect(() => {
        return () => clearMotionTimers();
    });

    function playerName(slot: number): string {
        return game.players.find(p => p.slotIndex === slot)?.name ?? `P${slot}`;
    }

    function handCount(slot: number): number {
        const hand = cs.hands[String(slot)];
        if (Array.isArray(hand)) return hand.length;
        if (hand && typeof hand === 'object' && 'count' in hand) return (hand as { count: number }).count;
        return 0;
    }

    function slotCanStillChallenge(slot: number): boolean {
        if (!active || active.answeringSlot === null) return false;
        if ((active.challengePassedSlots ?? []).includes(slot)) return false;
        if (handCount(slot) === 1) return false;
        if (handCount(active.answeringSlot) === 1) return false;
        if (slot === active.answeringSlot) return false;
        if (slot === active.askingSlot && active.matched === true) return false;
        return true;
    }

    const waitingChallengerNames = $derived(
        game.players.filter(p => p.name.trim() && slotCanStillChallenge(p.slotIndex)).map(p => p.name)
    );
    const playUi = $derived(playUiFromGameState(cs, mySlot));
    const showHand = $derived(!canAsk && (!playUi.hideHand || motionActive));
    /** What the local player must do now. Null while the result of the last answer is still animating. */
    const action = $derived(motionActive ? null : playUi.actionKind);
    const headline = $derived(
        turnHeadline({
            state: cs,
            mySlot,
            nameOf: playerName,
            waitingChallengerNames,
            showResultOf: motionActive ? resolvedTurn : null
        })
    );
    const showDilemma = $derived(
        (!!active?.dilemmaId && phase !== 'ASK') || (!!resolvedTurn && (motionActive || phase === 'GAME_OVER'))
    );
    /** The hand is the control surface for these two; every other action happens on the Dilemma card. */
    const actsOnDilemma = $derived(action !== null && action !== 'ask' && action !== 'give_card');

    /** Each step starts at its headline, even for a player who had scrolled down. */
    $effect(() => {
        void phase;
        void action;
        if (!gameBody) return;
        gameBody.scrollTop = 0;
        gameBody.scrollIntoView({ block: 'start' });
    });

    function prefersReducedMotion(): boolean {
        return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function clearMotionTimers() {
        for (const timer of motionTimers) clearTimeout(timer);
        motionTimers = [];
    }

    function finishMotion() {
        motionPhase = 'idle';
        motion = null;
        heldHand = null;
        previousHand = [...myHand];
    }

    function startCardMotion(resolved: NonNullable<typeof resolvedTurn>, handBefore: string[], handAfter: string[]) {
        clearMotionTimers();
        const nextMotion =
            resolved.askingSlot === mySlot
                ? cardMotionFromHands(handBefore, handAfter, resolved.dilemmaId, resolved.matched)
                : {
                      discardedId: resolved.dilemmaId,
                      drawnId: resolved.matched ? null : 'replacement',
                      matched: resolved.matched
                  };
        motion = nextMotion;
        heldHand = resolved.askingSlot === mySlot ? [...handBefore] : null;
        motionPhase = 'discard';
        if (resolved.askingSlot === mySlot && cs.phase !== 'GAME_OVER') {
            playSoundSafe(audioSystem, resolved.matched ? SOUNDS.MATCH : SOUNDS.MISS);
        }
        const discardWait = prefersReducedMotion() ? 0 : DISCARD_MS;
        const drawWait = prefersReducedMotion() ? 0 : DRAW_MS;
        motionTimers.push(
            setTimeout(() => {
                if (nextMotion?.drawnId) {
                    if (resolved.askingSlot === mySlot) {
                        heldHand = [...handAfter];
                    }
                    motionPhase = 'draw';
                    motionTimers.push(setTimeout(() => finishMotion(), drawWait));
                    return;
                }
                finishMotion();
            }, discardWait)
        );
    }

    async function run(fn: () => Promise<{ game: GameRecord }>) {
        busy = true;
        error = null;
        try {
            const res = await fn();
            onUpdated(res.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Action failed';
        } finally {
            busy = false;
        }
    }

    const api = $derived(new GameApiClient(game.gameId));

    function dilemmaPrompt(id: string): string {
        return getDilemmaById(id)?.prompt ?? id;
    }
</script>

{#snippet hand()}
    <HandPanel
        hand={displayedHand}
        replyText={phase === 'GAME_OVER' ? null : replyLabel(myReply)}
        replyInPlay={phase === 'ANSWER' && active?.askingSlot === mySlot}
        discardingId={motionPhase === 'discard' ? (motion?.discardedId ?? null) : null}
        drawingId={motionPhase === 'draw' ? (motion?.drawnId ?? null) : null}
        {busy}
        onGive={action === 'give_card' ? id => run(() => api.giveCard(mySlot, id)) : undefined}
    />
{/snippet}

<div class="game">
    <div class="game-body" bind:this={gameBody}>
        {#if error}
            <p class="error" role="alert">{error}</p>
        {/if}

        {#if canAsk && !motionActive}
            <AskPanel
                hand={displayedHand}
                replyText={replyLabel(myReply)}
                {otherPlayers}
                {busy}
                onAsk={(dilemmaId, targetSlot) => void run(() => api.ask(mySlot, dilemmaId, targetSlot))}
            />
        {:else}
            <TurnHeader {headline} autoPassSeconds={challengeTimerActive ? challengeSecondsLeft : null} />
        {/if}

        {#if phase === 'GAME_OVER' && onShowSummary}
            <div class="row" data-testid="game-over-panel">
                <ActionButton onclick={onShowSummary} data-testid="view-game-summary">View summary</ActionButton>
            </div>
        {/if}

        {#if action === 'give_card'}
            {@render hand()}
        {/if}

        {#if showDilemma}
            <DilemmaCard
                prompt={shownPrompt}
                resolved={resolvedTurn}
                {active}
                judgeVerdict={cs.judgeVerdict}
                judgeReason={cs.judgeReason}
                {mySlot}
                nameOf={playerName}
                highlighted={actsOnDilemma}
            >
                {#if action === 'answer'}
                    <AnswerControls
                        {busy}
                        onAnswer={(answer, reason) => run(() => api.answer(mySlot, answer, reason))}
                    />
                {:else if action === 'challenge'}
                    <ChallengeControls
                        {busy}
                        onPass={() => run(() => api.passChallenge(mySlot))}
                        onChallenge={reason => run(() => api.challenge(mySlot, reason))}
                    />
                {:else if action === 'defense'}
                    <StatementForm
                        label="Your defense"
                        submitLabel="Submit defense"
                        {busy}
                        onSubmit={text => run(() => api.defense(mySlot, text))}
                    />
                {:else if action === 'rebuttal'}
                    <StatementForm
                        label="Your last word"
                        submitLabel="Submit rebuttal"
                        skipLabel="Skip"
                        {busy}
                        onSubmit={text => run(() => api.rebuttal(mySlot, text))}
                    />
                {:else if action === 'vote'}
                    <div class="row">
                        <ActionButton disabled={busy} onclick={() => run(() => api.vote(mySlot, 'SINCERE'))}>
                            Sincere
                        </ActionButton>
                        <ActionButton disabled={busy} onclick={() => run(() => api.vote(mySlot, 'BLUFF'))}>
                            Bluff
                        </ActionButton>
                    </div>
                {:else if action === 'continue'}
                    <div class="row">
                        <ActionButton
                            disabled={busy}
                            data-testid="continue-turn"
                            onclick={() => run(() => api.continueTurn(mySlot))}
                        >
                            Continue
                        </ActionButton>
                    </div>
                {/if}
            </DilemmaCard>
        {/if}

        {#if motion && motionPhase === 'draw' && resolvedTurn?.askingSlot !== mySlot}
            <p class="muted" data-testid="card-draw">{playerName(resolvedTurn?.askingSlot ?? -1)} draws a new card.</p>
        {/if}

        {#if showHand && action !== 'give_card'}
            {@render hand()}
        {/if}

        <div class="turn-log" data-testid="turn-log">
            <Accordion bind:value={turnLogOpen}>
                <AccordionItem id="turn-log" title={turnLogTitle}>
                    {#if cs.turnLog.length === 0}
                        <p class="muted">No turns yet.</p>
                    {:else}
                        <ol class="log-list">
                            {#each [...cs.turnLog].reverse() as entry}
                                <li>
                                    <strong>{playerName(entry.askingSlot)}</strong> asked
                                    <strong>{playerName(entry.answeringSlot)}</strong>:
                                    {entry.prompt}
                                    → {replyLabel(entry.answer)}
                                    {#if entry.dependsReason}({entry.dependsReason}){/if}
                                    · Desired Reply {replyLabel(entry.replyWas)}
                                    ({entry.matched ? 'match' : 'miss'})
                                    {#if entry.challenge}
                                        · Challenge by {playerName(entry.challenge.challengerSlot)}:
                                        {entry.challenge.outcome}
                                        {#if entry.challenge.sincereVotes + entry.challenge.bluffVotes > 0}
                                            ({entry.challenge.sincereVotes} sincere / {entry.challenge.bluffVotes} bluff)
                                        {/if}
                                        {#if entry.challenge.judgeReason}
                                            · Judge: {entry.challenge.judgeReason}
                                        {/if}
                                    {/if}
                                </li>
                            {/each}
                        </ol>
                    {/if}
                </AccordionItem>
            </Accordion>
        </div>

        {#if footer}
            <div class="game-footer">
                {@render footer()}
            </div>
        {/if}
    </div>
</div>

<style>
    .game {
        max-width: 960px;
        margin: 0 auto;
        width: 100%;
        height: 100%;
        min-height: 0;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
    }
    .game-body {
        flex: 1;
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
        box-sizing: border-box;
        -webkit-overflow-scrolling: touch;
    }
    .game-footer {
        margin-top: 0.25rem;
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .error {
        color: #f87171;
    }
    .muted {
        margin: 0;
        color: #a1a1aa;
    }
    .turn-log {
        margin-top: 0.25rem;
    }
    .log-list {
        margin: 0;
        padding-left: 1.25rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        font-size: 0.9rem;
    }

    @media (max-width: 1024px) {
        .game-body {
            padding-left: calc(1rem + env(safe-area-inset-left, 0px));
            padding-right: calc(1rem + env(safe-area-inset-right, 0px));
        }
    }

    @media (min-width: 1025px) {
        .game {
            height: auto;
            min-height: 100%;
            max-height: none;
        }
        .game-body {
            /* Desktop: side panel main scrolls; body expands naturally */
            overflow: visible;
            flex: none;
        }
    }
</style>
