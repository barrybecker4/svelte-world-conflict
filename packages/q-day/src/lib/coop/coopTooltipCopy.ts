import type { Archetype, CoopRole } from '#lib/core/coop/types.js';
import type { SchemeId } from '#lib/core/types.js';

export const METER_TIPS = {
    difficulty:
        'Easy has no migration cap. Standard allows two migrations per epoch; Hard allows one. Unused block bytes may carry over on Standard/Hard.',
    epoch: 'One planning round. When every human seat is Ready, AI acts and the epoch advances.',
    migrations:
        'How many wallets the team can still migrate this epoch. Planned (not yet migrated) wallets reserve a slot. The cap resets when the epoch advances.',
    quantum:
        'Toy quantum pressure toward Q-Day. Unmigrated schnorr wallets lose value as this climbs; hitting the threshold is catastrophic.',
    blockBytes: 'Migration budget remaining this epoch. Larger post-quantum signatures spend more bytes.',
    migrated:
        'Portfolio value already migrated to a post-quantum scheme versus total. Migrate every wallet to end the run early and raise your speed score.',
    timer: 'Planning countdown. When it hits zero you are marked Ready automatically.'
} as const;

export const ACTION_TIPS = {
    migrate:
        'Spend block bytes to carry out the planned scheme on the selected wallet. Choosing a scheme only plans — Migrate applies it.',
    research:
        'Spend from the shared research pool to raise scheme health. Health is a TOY teaching meter, not real assurance.',
    ready: 'Lock in for this epoch. Planned schemes do not migrate on Ready — click Migrate first. When all humans are ready, time advances (unless every wallet is already migrated).'
} as const;

export const FIT_PART_TIPS = {
    signatureSize: 'Higher when the scheme’s signatures are smaller (easier to fit in block budget).',
    keySize: 'Higher when public keys are smaller.',
    stateRisk: 'Higher when the scheme does not need careful stateful tracking (SHRINCS scores lower).',
    implementationRisk: 'Higher when the scheme is simpler to implement safely in the real world story.',
    quantumSafety: 'Higher for post-quantum schemes. Schnorr always scores poorly here — that is why you migrate.'
} as const;

export const EVENT_LOG_TIP =
    'Recent epoch events: migrations, research, quantum pressure, fee spikes, and other TOY story beats.';

export const SCHEME_TIPS: Record<SchemeId, string> = {
    schnorr: 'Today’s tiny signatures. Fast and small — but toy Shor breaks them. Migrate away before Q-Day.',
    'slh-dsa': 'Hash-based (SPHINCS+ family). Conservative and stateless; signatures are large. Strong cold-vault fit.',
    shrincs:
        'Stateful hash signatures with a fallback path. Smaller when state is tracked; naive restore enables reuse.',
    'ml-dsa': 'Lattice standard (Dilithium family). Solid all-rounder for hot wallets and treasuries. No ticket state.',
    falcon: 'Compact lattice signatures (FN-DSA family). Smaller/faster verify story; harder to implement correctly.'
};

export const SCHEME_HEALTH_TIP =
    'Scheme health (0–100). Research raises it. TOY meter for team readiness — not a real security rating.';

export const ARCHETYPE_TIPS: Record<Archetype, string> = {
    'cold-vault': 'Offline long-term storage. Prefers conservative, large hash signatures (slh-dsa).',
    'hardware-wallet': 'Device-held keys. Likes smaller stateful hash signatures when tickets are tracked (shrincs).',
    'exchange-hot': 'Online high-throughput wallet. Prefers lattice standards with no state (ml-dsa).',
    lightning: 'Payment-channel style: wants compact signatures (falcon).',
    'multisig-treasury': 'Shared control treasury. Prefers robust lattice schemes (ml-dsa).'
};

export const ROLE_TIPS: Record<CoopRole, string> = {
    'hardware-lead': 'Coordinates device and key-ceremony concerns. Still migrates wallets like everyone else.',
    'node-operator': 'Watches block space and network fit. Still migrates wallets like everyone else.',
    'security-researcher': 'Pushes research into scheme health. Still migrates wallets like everyone else.',
    'wallet-owner': 'Champions end-user wallets in the portfolio. Still migrates wallets like everyone else.'
};

export function walletTip(archetype: Archetype, value: number, migrated: boolean, planned = false): string {
    const base = ARCHETYPE_TIPS[archetype];
    const valueBit = `Value ${value} counts toward the Migrated meter when moved off schnorr.`;
    const state = migrated
        ? 'Already migrated — this value is safer from the quantum clock in this toy.'
        : planned
          ? 'Planned only — not migrated yet. Click Migrate to spend the reserved slot.'
          : 'Not migrated yet — select it, choose a scheme, then Migrate.';
    return `${base} ${valueBit} ${state}`;
}
