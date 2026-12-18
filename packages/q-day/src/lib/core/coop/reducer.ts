import { schemeDisplayName } from '../displayNames';
import { collectAiActions } from './ai';
import { finishIfNeeded, resolveEpoch } from './epoch';
import { scoreFit } from './fit';
import {
    appendPing,
    canRelayBoost,
    canResearch,
    canShield,
    migrationCostForRole,
    NODE_RELAY_BOOST_BYTES,
    pingDetail,
    RESEARCH_HEAL,
    seatByIndex
} from './roles';
import { canStageWallet, isStagedWallet, migrationsRemaining } from './staging';
import { COOP_SCHEMES, type CoopAction, type CoopState } from './types';

export interface AiDemoFrame {
    state: CoopState;
    caption: string;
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
        if (!action.scheme)
            return `${actorName(before, action.seatIndex)} clears the plan for ${walletLabel(before, action.walletId)}.`;
        return `${actorName(before, action.seatIndex)} stages ${walletLabel(before, action.walletId)} for ${schemeDisplayName(action.scheme)}.`;
    }
    if (action.type === 'migrate') {
        const wallet = before.wallets.find(entry => entry.id === action.walletId);
        const scheme = wallet?.chosenScheme ? schemeDisplayName(wallet.chosenScheme) : 'a post-quantum scheme';
        return `${actorName(before, action.seatIndex)} migrates ${walletLabel(before, action.walletId)} to ${scheme}.`;
    }
    if (action.type === 'research') {
        return `${actorName(before, action.seatIndex)} researches ${schemeDisplayName(action.scheme)}.`;
    }
    if (action.type === 'claimWallet') {
        return `${actorName(before, action.seatIndex)} claims ${walletLabel(before, action.walletId)}.`;
    }
    if (action.type === 'unclaimWallet') {
        return `${actorName(before, action.seatIndex)} releases ${walletLabel(before, action.walletId)}.`;
    }
    if (action.type === 'relayBoost') {
        return `${actorName(before, action.seatIndex)} fires a relay boost (+${NODE_RELAY_BOOST_BYTES.toLocaleString()} B).`;
    }
    if (action.type === 'shieldWallet') {
        return `${actorName(before, action.seatIndex)} shields ${walletLabel(before, action.walletId)}.`;
    }
    if (action.type === 'ping') {
        return pingDetail(
            action.kind,
            actorName(before, action.seatIndex),
            action.walletId ? walletLabel(before, action.walletId) : undefined,
            action.scheme ? schemeDisplayName(action.scheme) : undefined
        );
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
        pings: state.pings.map(ping => ({ ...ping })),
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
    const actor = seatName(state, action.seatIndex);
    if (!wallet || wallet.migrated || !actor) return state;
    if (action.scheme === null) {
        if (!isStagedWallet(wallet) || wallet.stagedBy !== actor) return state;
        wallet.chosenScheme = null;
        wallet.stagedBy = null;
        if (state.lastFitBreakdown?.walletId === wallet.id) state.lastFitBreakdown = null;
        state.sequence += 1;
        state.log.push({
            epoch: state.epoch,
            kind: 'epoch-start',
            detail: `${actor} cleared the plan for ${wallet.label}.`
        });
        return state;
    }
    if (action.scheme === 'schnorr' || !COOP_SCHEMES.includes(action.scheme) || wallet.chosenScheme === action.scheme)
        return state;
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
            detail: `${actor} replaced ${previousStager}'s plan on ${wallet.label} (${schemeDisplayName(previousScheme)} → ${schemeDisplayName(action.scheme)}). Plans do not migrate until someone clicks Migrate.`
        });
    }
    return state;
}

function applyMigrate(state: CoopState, action: Extract<CoopAction, { type: 'migrate' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    if (wallet.claimedBySeat !== null && wallet.claimedBySeat !== action.seatIndex) return state;
    const seat = seatByIndex(state.seats, action.seatIndex);
    if (!seat) return state;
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
    const cost = migrationCostForRole(
        scheme,
        state.schemeHealth[scheme] ?? 100,
        state.healthCostThreshold,
        seat.role,
        wallet.archetype
    );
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
    wallet.claimedBySeat = null;
    wallet.shielded = false;
    wallet.migratedAtEpoch = state.epoch;
    wallet.bytesSpent = cost;
    const fit = scoreFit(wallet.archetype, scheme).total;
    state.sequence += 1;
    const schemeName = schemeDisplayName(scheme);
    let detail: string;
    if (actor && stager && stager !== actor) {
        detail = `${actor} migrated ${wallet.label} to ${schemeName} (fit ${fit}/100; plan staged by ${stager}).`;
    } else if (actor) {
        detail = `${actor} migrated ${wallet.label} to ${schemeName} (fit ${fit}/100).`;
    } else {
        detail = `${wallet.label} migrated to ${schemeName} (fit ${fit}/100).`;
    }
    state.log.push({
        epoch: state.epoch,
        kind: 'migrated',
        detail
    });
    return finishIfNeeded(state);
}

function applyResearch(state: CoopState, action: Extract<CoopAction, { type: 'research' }>) {
    const seat = seatByIndex(state.seats, action.seatIndex);
    if (!seat || !canResearch(seat.role)) return state;
    if (state.researchPool <= 0) return state;
    const current = state.schemeHealth[action.scheme] ?? 100;
    if (current >= 100) return state;
    const nextHealth = Math.min(100, current + RESEARCH_HEAL);
    const actor = seatName(state, action.seatIndex);
    state.researchPool -= 1;
    state.schemeHealth[action.scheme] = nextHealth;
    state.sequence += 1;
    const schemeName = schemeDisplayName(action.scheme);
    state.log.push({
        epoch: state.epoch,
        kind: 'researched',
        detail: actor
            ? `${actor} researched ${schemeName} → health ${nextHealth}/100.`
            : `Research raised ${schemeName} health to ${nextHealth}/100.`
    });
    return state;
}

function applyClaimWallet(state: CoopState, action: Extract<CoopAction, { type: 'claimWallet' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated) return state;
    if (wallet.claimedBySeat !== null && wallet.claimedBySeat !== action.seatIndex) return state;
    for (const other of state.wallets) {
        if (other.claimedBySeat === action.seatIndex && other.id !== wallet.id) {
            other.claimedBySeat = null;
        }
    }
    wallet.claimedBySeat = action.seatIndex;
    const actor = seatName(state, action.seatIndex);
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'claimed',
        detail: actor ? `${actor} claims ${wallet.label} this epoch.` : `${wallet.label} claimed.`
    });
    return state;
}

function applyUnclaimWallet(state: CoopState, action: Extract<CoopAction, { type: 'unclaimWallet' }>) {
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.claimedBySeat !== action.seatIndex) return state;
    wallet.claimedBySeat = null;
    state.sequence += 1;
    return state;
}

function applyRelayBoost(state: CoopState, action: Extract<CoopAction, { type: 'relayBoost' }>) {
    const seat = seatByIndex(state.seats, action.seatIndex);
    if (!seat || !canRelayBoost(seat.role) || seat.abilityUsedThisEpoch) return state;
    seat.abilityUsedThisEpoch = true;
    state.blockBytesRemaining += NODE_RELAY_BOOST_BYTES;
    const actor = seatName(state, action.seatIndex);
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'relay-boost',
        detail: actor
            ? `${actor} relay-boosts the block (+${NODE_RELAY_BOOST_BYTES.toLocaleString()} B).`
            : `Relay boost +${NODE_RELAY_BOOST_BYTES.toLocaleString()} B.`
    });
    return state;
}

function applyShieldWallet(state: CoopState, action: Extract<CoopAction, { type: 'shieldWallet' }>) {
    const seat = seatByIndex(state.seats, action.seatIndex);
    if (!seat || !canShield(seat.role) || seat.abilityUsedThisEpoch) return state;
    const wallet = state.wallets.find(entry => entry.id === action.walletId);
    if (!wallet || wallet.migrated || wallet.shielded) return state;
    seat.abilityUsedThisEpoch = true;
    wallet.shielded = true;
    const actor = seatName(state, action.seatIndex);
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'shielded',
        detail: actor
            ? `${actor} shields ${wallet.label} from the next Shor pass.`
            : `${wallet.label} shielded from the next Shor pass.`
    });
    return state;
}

function applyPing(state: CoopState, action: Extract<CoopAction, { type: 'ping' }>) {
    const seat = seatByIndex(state.seats, action.seatIndex);
    if (!seat) return state;
    if (action.walletId) {
        const wallet = state.wallets.find(entry => entry.id === action.walletId);
        if (!wallet) return state;
    }
    const name = seat.name?.trim() ? seat.name : `Seat ${action.seatIndex}`;
    const detail = pingDetail(
        action.kind,
        name,
        action.walletId ? walletLabel(state, action.walletId) : undefined,
        action.scheme ? schemeDisplayName(action.scheme) : undefined
    );
    const ping = {
        id: `p${state.sequence + 1}-${action.seatIndex}`,
        epoch: state.epoch,
        seatIndex: action.seatIndex,
        seatName: name,
        kind: action.kind,
        walletId: action.walletId,
        scheme: action.scheme,
        detail
    };
    state.pings = appendPing(state.pings, ping);
    state.sequence += 1;
    state.log.push({
        epoch: state.epoch,
        kind: 'ping',
        detail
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
    if (
        'seatIndex' in action &&
        action.type !== 'unmarkReady' &&
        action.type !== 'ping' &&
        seatByIndex(state.seats, action.seatIndex)?.ready
    )
        return state;

    let next = cloneState(state);

    if (action.type === 'chooseScheme') return applyChooseScheme(next, action);
    if (action.type === 'migrate') return applyMigrate(next, action);
    if (action.type === 'research') return applyResearch(next, action);
    if (action.type === 'claimWallet') return applyClaimWallet(next, action);
    if (action.type === 'unclaimWallet') return applyUnclaimWallet(next, action);
    if (action.type === 'relayBoost') return applyRelayBoost(next, action);
    if (action.type === 'shieldWallet') return applyShieldWallet(next, action);
    if (action.type === 'ping') return applyPing(next, action);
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
        return next;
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
