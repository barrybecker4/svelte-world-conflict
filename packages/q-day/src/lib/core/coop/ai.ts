import { bestSchemeForArchetype } from './fit';
import { canRelayBoost, canResearch, canShield, migrationCostForRole, NODE_RELAY_BOOST_BYTES } from './roles';
import { isStagedWallet, migrationsRemaining } from './staging';
import type { SchemeId } from '../types';
import type { CoopAction, CoopState, PlayerSeat } from './types';
import { COOP_SCHEMES } from './types';

function planMigrations(
    state: CoopState,
    seat: PlayerSeat,
    budget: number,
    migrationsLeft: number,
    alreadyQueued: Set<string>
): { actions: CoopAction[]; budget: number; migrationsUsed: number } {
    const actions: CoopAction[] = [];
    let remainingBudget = budget;
    let remainingMigrations = migrationsLeft;
    let migrationsUsed = 0;
    const seatIndex = seat.slotIndex;

    const wallets =
        state.difficulty === 'hard'
            ? [...state.wallets].sort((a, b) => a.exposure - b.exposure || b.value - a.value)
            : state.wallets;
    for (const wallet of wallets) {
        if (wallet.migrated) continue;
        if (alreadyQueued.has(wallet.id)) continue;
        if (wallet.claimedBySeat !== null && wallet.claimedBySeat !== seatIndex) continue;
        if (remainingMigrations <= 0) break;
        const costFor = (scheme: SchemeId) =>
            migrationCostForRole(
                scheme,
                state.schemeHealth[scheme] ?? 100,
                state.healthCostThreshold,
                seat.role,
                wallet.archetype
            );
        const urgent = state.quantumLevel + 1 >= wallet.exposure;
        const candidates = urgent
            ? COOP_SCHEMES.filter(id => id !== 'schnorr' && costFor(id) <= remainingBudget)
            : COOP_SCHEMES;
        if (!candidates.length) continue;
        const scheme = bestSchemeForArchetype(wallet.archetype, candidates);
        const cost = costFor(scheme);
        if (cost > remainingBudget) continue;
        if (wallet.claimedBySeat !== seatIndex) {
            actions.push({ type: 'claimWallet', walletId: wallet.id, seatIndex });
        }
        actions.push({
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme,
            seatIndex
        });
        actions.push({
            type: 'migrate',
            walletId: wallet.id,
            seatIndex
        });
        alreadyQueued.add(wallet.id);
        remainingBudget -= cost;
        remainingMigrations -= 1;
        migrationsUsed += 1;
    }

    actions.push({ type: 'markReady', seatIndex });
    return { actions, budget: remainingBudget, migrationsUsed };
}

function planResearch(state: CoopState, seat: PlayerSeat): CoopAction[] {
    if (!canResearch(seat.role) || state.researchPool <= 0) return [];
    let lowest: (typeof COOP_SCHEMES)[number] | null = null;
    let lowestHealth = 100;
    for (const scheme of COOP_SCHEMES) {
        if (scheme === 'schnorr') continue;
        const health = state.schemeHealth[scheme] ?? 100;
        if (health < lowestHealth) {
            lowestHealth = health;
            lowest = scheme;
        }
    }
    if (!lowest || lowestHealth >= 100) return [];
    return [{ type: 'research', scheme: lowest, seatIndex: seat.slotIndex }];
}

function planRelayBoost(state: CoopState, seat: PlayerSeat, budget: number): CoopAction[] {
    if (!canRelayBoost(seat.role) || seat.abilityUsedThisEpoch) return [];
    const remaining = migrationsRemaining(state);
    const migrationsLeft = remaining === null ? Number.POSITIVE_INFINITY : remaining;
    if (migrationsLeft <= 0) return [];

    for (const wallet of state.wallets) {
        if (wallet.migrated) continue;
        if (wallet.claimedBySeat !== null && wallet.claimedBySeat !== seat.slotIndex) continue;
        const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
        const cost = migrationCostForRole(
            scheme,
            state.schemeHealth[scheme] ?? 100,
            state.healthCostThreshold,
            seat.role,
            wallet.archetype
        );
        if (cost > budget && cost <= budget + NODE_RELAY_BOOST_BYTES) {
            return [{ type: 'relayBoost', seatIndex: seat.slotIndex }];
        }
    }
    return [];
}

function planShield(state: CoopState, seat: PlayerSeat): CoopAction[] {
    if (!canShield(seat.role) || seat.abilityUsedThisEpoch) return [];
    let best: (typeof state.wallets)[number] | null = null;
    for (const wallet of state.wallets) {
        if (wallet.migrated || wallet.shielded) continue;
        if (state.quantumLevel + 1 < wallet.exposure) continue;
        if (!best || wallet.value > best.value) best = wallet;
    }
    if (!best) return [];
    return [{ type: 'shieldWallet', walletId: best.id, seatIndex: seat.slotIndex }];
}

/** Human-staged wallets reserve migration slots; AI must not steal them. */
function reservedWalletIds(state: CoopState): Set<string> {
    return new Set(state.wallets.filter(isStagedWallet).map(wallet => wallet.id));
}

/** Deterministic AI: pick best PQ scheme per unmigrated wallet and migrate if budget/cap allows. */
export function chooseSchemeByFit(state: CoopState, seatIndex: number): CoopAction[] {
    const seat = state.seats.find(entry => entry.slotIndex === seatIndex);
    if (!seat) return [];

    const remaining = migrationsRemaining(state);
    const reserved = reservedWalletIds(state);
    const migrationsLeft = remaining === null ? Number.POSITIVE_INFINITY : Math.max(0, remaining - reserved.size);

    return planMigrations(state, seat, state.blockBytesRemaining, migrationsLeft, new Set(reserved)).actions;
}

export function collectAiActions(state: CoopState): CoopAction[] {
    const actions: CoopAction[] = [];
    let budget = state.blockBytesRemaining;
    let migrationsUsed = state.migrationsThisEpoch;
    const queued = reservedWalletIds(state);
    // Reserved stages already claim slots even though migrationsThisEpoch has not increased yet.
    migrationsUsed += queued.size;

    for (const seat of state.seats) {
        if (!seat.isAI) continue;
        if (seat.ready) continue;

        actions.push(...planResearch(state, seat));
        const boost = planRelayBoost(state, seat, budget);
        if (boost.length > 0) {
            actions.push(...boost);
            budget += NODE_RELAY_BOOST_BYTES;
        }
        actions.push(...planShield(state, seat));

        const cap = state.migrationsPerEpoch;
        const migrationsLeft = cap === null ? Number.POSITIVE_INFINITY : Math.max(0, cap - migrationsUsed);

        const planned = planMigrations(state, seat, budget, migrationsLeft, queued);
        actions.push(...planned.actions);
        budget = planned.budget;
        migrationsUsed += planned.migrationsUsed;
    }
    return actions;
}
