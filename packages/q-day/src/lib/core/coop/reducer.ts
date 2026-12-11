import { collectAiActions } from './ai';
import { resolveEpoch } from './epoch';
import { effectiveMigrationCostBytes, scoreFit } from './fit';
import { buildRunReview } from './review';
import { computeRunScore } from './score';
import { canStageWallet, isStagedWallet, migrationsRemaining } from './staging';
import type { CoopAction, CoopState } from './types';

export interface AiDemoFrame {
    state: CoopState;
    caption: string;
}

const SCHEME_LABELS: Record<string, string> = {
    schnorr: 'Schnorr',
    'slh-dsa': 'SLH-DSA',
    shrincs: 'SHRINCS',
    'ml-dsa': 'ML-DSA',
    falcon: 'Falcon'
};

function schemeLabel(id: string): string {
    return SCHEME_LABELS[id] ?? id;
}

function actorName(state: CoopState, seatIndex: number): string {
    return state.seats.find(seat => seat.slotIndex === seatIndex)?.name ?? `Seat ${seatIndex}`;
}

function walletLabel(state: CoopState, walletId: string): string {
    return state.wallets.find(wallet => wallet.id === walletId)?.label ?? walletId;
}

function actionChanged(before: CoopState, after: CoopState): boolean {
    return after.sequence !== before.sequence || after.phase !== before.phase || after.epoch !== before.epoch;
}

function captionForAction(before: CoopState, action: CoopAction): string {
    if (action.type === 'chooseScheme') {
        return `${actorName(before, action.seatIndex)} stages ${walletLabel(before, action.walletId)} for ${schemeLabel(action.scheme)}.`;
    }
    if (action.type === 'migrate') {
        const wallet = before.wallets.find(entry => entry.id === action.walletId);
        const scheme = wallet?.chosenScheme ? schemeLabel(wallet.chosenScheme) : 'a post-quantum scheme';
        return `${actorName(before, action.seatIndex)} migrates ${walletLabel(before, action.walletId)} to ${scheme}.`;
    }
    if (action.type === 'research') {
        return `${actorName(before, action.seatIndex)} researches ${schemeLabel(action.scheme)}.`;
    }
    if (action.type === 'markReady') {
        return `${actorName(before, action.seatIndex)} marks ready.`;
    }
    if (action.type === 'unmarkReady') {
        return `${actorName(before, action.seatIndex)} returns to planning.`;
    }
    return 'The board updates.';
}

function captionForEpoch(before: CoopState, after: CoopState): string {
    const added = after.log.slice(before.log.length);
    const ending = added.find(entry => entry.detail.includes('Q-Day') || entry.detail.includes('run complete'));
    if (ending) return ending.detail;
    const event = added.find(
        entry => entry.kind !== 'shor-loss' && entry.kind !== 'migrated' && entry.kind !== 'researched'
    );
    const losses = added.filter(entry => entry.kind === 'shor-loss');
    const parts = [`Epoch ${after.epoch} begins`];
    if (event) parts.push(event.detail);
    if (losses.length === 1) parts.push(losses[0]!.detail);
    else if (losses.length > 1) parts.push(`${losses.length} wallets lose value to quantum exposure`);
    return `${parts.join(' — ')}.`;
}

function cloneState(state: CoopState): CoopState {
    return {
        ...state,
        wallets: state.wallets.map(wallet => ({ ...wallet })),
        seats: state.seats.map(seat => ({ ...seat })),
        schemeHealth: { ...state.schemeHealth },
        log: [...state.log],
        migrationActorsThisEpoch: [...(state.migrationActorsThisEpoch ?? [])],
        lastFitBreakdown: state.lastFitBreakdown ? { ...state.lastFitBreakdown } : null,
        runReview: state.runReview
            ? {
                  ...state.runReview,
                  credit: state.runReview.credit.map(line => ({ ...line })),
                  wallets: state.runReview.wallets.map(wallet => ({ ...wallet })),
                  lessons: [...state.runReview.lessons]
              }
            : null
    };
}

function allHumansReady(state: CoopState): boolean {
    const humans = state.seats.filter(seat => !seat.isAI);
    if (humans.length === 0) return state.seats.every(seat => seat.ready);
    return humans.every(seat => seat.ready);
}

function seatName(state: CoopState, seatIndex: number): string | null {
    const seat = state.seats.find(entry => entry.slotIndex === seatIndex);
    return seat?.name?.trim() ? seat.name : null;
}

function applyChooseScheme(state: CoopState, action: Extract<CoopAction, { type: 'chooseScheme' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    if (!canStageWallet(state, wallet.id)) {
        state.sequence += 1;
        state.log.push({
            epoch: state.epoch,
            kind: 'epoch-start',
            detail: `Cannot plan ${wallet.label} — all migration slots this epoch are reserved by other planned wallets. Migrate or clear a plan first.`
        });
        return state;
    }
    const previousStager = wallet.stagedBy ?? null;
    const previousScheme = wallet.chosenScheme;
    const actor = seatName(state, action.seatIndex);
    wallet.chosenScheme = action.scheme;
    wallet.stagedBy = actor;
    const breakdown = scoreFit(wallet.archetype, action.scheme);
    breakdown.walletId = wallet.id;
    state.lastFitBreakdown = breakdown;
    state.sequence += 1;
    if (previousStager && actor && previousStager !== actor && previousScheme && previousScheme !== 'schnorr') {
        state.log.push({
            epoch: state.epoch,
            kind: 'epoch-start',
            detail: `${actor} replaced ${previousStager}'s plan on ${wallet.label} (${schemeLabel(previousScheme)} → ${schemeLabel(action.scheme)}). Plans do not migrate until someone clicks Migrate.`
        });
    }
    return state;
}

function allWalletsMigrated(state: CoopState): boolean {
    return state.wallets.length > 0 && state.wallets.every(w => w.migrated);
}

function applyWinIfComplete(state: CoopState): CoopState {
    if (state.phase === 'won' || !allWalletsMigrated(state)) return state;
    state.phase = 'won';
    state.runScore = computeRunScore(state);
    state.runReview = buildRunReview(state);
    state.log.push({
        epoch: state.epoch,
        kind: 'epoch-start',
        detail: `Portfolio fully migrated at epoch ${state.epoch} — run complete (${state.runScore.label}).`
    });
    return state;
}

function applyMigrate(state: CoopState, action: Extract<CoopAction, { type: 'migrate' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    const scheme = wallet.chosenScheme;
    if (!scheme || scheme === 'schnorr') return state;
    const actor = seatName(state, action.seatIndex);
    const remaining = migrationsRemaining(state);
    if (remaining !== null && remaining <= 0) {
        state.sequence += 1;
        state.log.push({
            epoch: state.epoch,
            kind: 'epoch-start',
            detail: actor
                ? `${actor}'s plan for ${wallet.label} was dropped — no migrations left this epoch.`
                : `Plan for ${wallet.label} was dropped — no migrations left this epoch.`
        });
        return state;
    }
    const cost = effectiveMigrationCostBytes(scheme, state.schemeHealth[scheme] ?? 100, state.healthCostThreshold);
    if (cost > state.blockBytesRemaining) return state;
    const stager = wallet.stagedBy ?? null;
    state.blockBytesRemaining -= cost;
    state.totalBytesSpent += cost;
    state.migrationsThisEpoch += 1;
    if (actor) {
        state.migrationActorsThisEpoch = [...(state.migrationActorsThisEpoch ?? []), actor];
    }
    wallet.scheme = scheme;
    wallet.migrated = true;
    wallet.stagedBy = null;
    wallet.chosenScheme = null;
    wallet.migratedAtEpoch = state.epoch;
    wallet.bytesSpent = cost;
    const fit = scoreFit(wallet.archetype, scheme).total;
    state.sequence += 1;
    let detail: string;
    if (actor && stager && stager !== actor) {
        detail = `${actor} migrated ${wallet.label} to ${scheme} (fit ${fit}/100; plan staged by ${stager}).`;
    } else if (actor) {
        detail = `${actor} migrated ${wallet.label} to ${scheme} (fit ${fit}/100).`;
    } else {
        detail = `${wallet.label} migrated to ${scheme} (fit ${fit}/100).`;
    }
    state.log.push({
        epoch: state.epoch,
        kind: 'migrated',
        detail
    });
    return applyWinIfComplete(state);
}

function applyResearch(state: CoopState, action: Extract<CoopAction, { type: 'research' }>) {
    if (state.researchPool <= 0) return state;
    const current = state.schemeHealth[action.scheme] ?? 100;
    if (current >= 100) return state;
    const nextHealth = Math.min(100, current + 8);
    const actor = seatName(state, action.seatIndex);
    state.researchPool -= 1;
    state.schemeHealth[action.scheme] = nextHealth;
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'researched',
        detail: actor
            ? `${actor} researched ${action.scheme} → health ${nextHealth}/100.`
            : `Research raised ${action.scheme} health to ${nextHealth}/100.`
    });
    return state;
}

function applyMarkReady(state: CoopState, action: Extract<CoopAction, { type: 'markReady' }>) {
    const seat = state.seats.find(entry => entry.slotIndex === action.seatIndex);
    if (!seat || seat.ready) return state;
    const remaining = migrationsRemaining(state);
    const myStaged = state.wallets.filter(wallet => isStagedWallet(wallet) && wallet.stagedBy === seat.name);
    if (remaining !== null && myStaged.length > remaining) {
        state.sequence += 1;
        state.log.push({
            epoch: state.epoch,
            kind: 'epoch-start',
            detail: `${seat.name} cannot ready yet — ${myStaged.length} planned migration(s) but only ${remaining} slot(s) left this epoch. Migrate or change plans first.`
        });
        return state;
    }
    seat.ready = true;
    state.sequence += 1;
    return state;
}

function applyUnmarkReady(state: CoopState, action: Extract<CoopAction, { type: 'unmarkReady' }>) {
    const seat = state.seats.find(entry => entry.slotIndex === action.seatIndex);
    if (!seat || !seat.ready) return state;
    seat.ready = false;
    state.sequence += 1;
    return state;
}

export function reduce(state: CoopState, action: CoopAction): CoopState {
    if (state.phase === 'won' || state.phase === 'lost') return state;

    let next = cloneState(state);

    if (action.type === 'chooseScheme') return applyChooseScheme(next, action);
    if (action.type === 'migrate') return applyMigrate(next, action);
    if (action.type === 'research') return applyResearch(next, action);
    if (action.type === 'markReady') {
        next = applyMarkReady(next, action);
        return next;
    }
    if (action.type === 'unmarkReady') {
        next = applyUnmarkReady(next, action);
        return next;
    }
    if (action.type === 'runAiTurn') {
        const aiActions = collectAiActions(next);
        for (const aiAction of aiActions) {
            next = reduce(next, aiAction);
        }
        return applyWinIfComplete(next);
    }
    if (action.type === 'advanceEpoch') {
        if (!allHumansReady(next) && next.seats.some(seat => !seat.isAI)) return state;
        // Ensure AI finished planning before epoch rolls.
        next = reduce(next, { type: 'runAiTurn' });
        if (next.phase === 'won' || next.phase === 'lost') return next;
        if (!next.seats.every(seat => seat.ready)) {
            for (const seat of next.seats) {
                if (!seat.ready) seat.ready = true;
            }
        }
        return resolveEpoch(next);
    }
    return state;
}

/** Record every AI action and epoch resolution of a full AI game (for Practice demo playback). */
export function recordFullAiGame(initial: CoopState): AiDemoFrame[] {
    const frames: AiDemoFrame[] = [{ state: initial, caption: 'Opening board. Step forward to watch each AI action.' }];
    let state = initial;
    let guard = 0;
    while (state.phase !== 'won' && state.phase !== 'lost' && guard < 40) {
        const aiActions = collectAiActions(state);
        for (const action of aiActions) {
            const before = state;
            const next = reduce(state, action);
            if (actionChanged(before, next)) {
                frames.push({ state: next, caption: captionForAction(before, action) });
            }
            state = next;
            if (state.phase === 'won' || state.phase === 'lost') break;
        }
        if (state.phase === 'won' || state.phase === 'lost') break;
        const beforeEpoch = state;
        state = reduce(state, { type: 'advanceEpoch' });
        frames.push({ state, caption: captionForEpoch(beforeEpoch, state) });
        guard += 1;
    }
    return frames;
}

/** Play until terminal using only AI + advanceEpoch (for sims). */
export function playFullAiGame(initial: CoopState): CoopState {
    let state = initial;
    let guard = 0;
    while (state.phase !== 'won' && state.phase !== 'lost' && guard < 40) {
        state = reduce(state, { type: 'runAiTurn' });
        state = reduce(state, { type: 'advanceEpoch' });
        guard += 1;
    }
    return state;
}
