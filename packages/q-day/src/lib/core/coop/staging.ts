import type { CoopState, Wallet } from './types';

/** True when a wallet has a PQ scheme planned but is not yet migrated. */
export function isStagedWallet(wallet: Wallet): boolean {
    return !wallet.migrated && wallet.chosenScheme != null && wallet.chosenScheme !== 'schnorr';
}

/** Unmigrated wallets with a post-quantum scheme chosen (slot reservations). */
export function stagedWallets(state: CoopState): Wallet[] {
    return state.wallets.filter(isStagedWallet);
}

export function stagedCount(state: CoopState): number {
    return stagedWallets(state).length;
}

/** Successful migrations still allowed this epoch, or null when uncapped. */
export function migrationsRemaining(state: CoopState): number | null {
    if (state.migrationsPerEpoch === null) return null;
    return Math.max(0, state.migrationsPerEpoch - state.migrationsThisEpoch);
}

/**
 * Slots not already claimed by staged plans.
 * Staging a new wallet requires an unreserved slot; migrating a staged wallet uses its reservation.
 */
export function unreservedMigrationSlots(state: CoopState): number | null {
    const remaining = migrationsRemaining(state);
    if (remaining === null) return null;
    return Math.max(0, remaining - stagedCount(state));
}

/** Whether choosing a scheme on this wallet would claim a new reserved slot. */
export function canStageWallet(state: CoopState, walletId: string): boolean {
    const wallet = state.wallets.find(entry => entry.id === walletId);
    if (!wallet || wallet.migrated) return false;
    if (isStagedWallet(wallet)) return true;
    const free = unreservedMigrationSlots(state);
    return free === null || free > 0;
}
