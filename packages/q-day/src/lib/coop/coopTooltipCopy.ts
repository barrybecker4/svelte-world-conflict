import type { Archetype, CoopRole } from '#lib/core/coop/types.js';
import { schemeDisplayName } from '#lib/core/displayNames.js';
import type { SchemeId } from '#lib/core/types.js';

export const METER_TIPS = {
    difficulty:
        'Easy has no migration cap. Standard and Hard allow one migration per epoch; Hard has leaner bytes and an earlier Q-Day. Unused block bytes may carry over on Standard/Hard.',
    epoch: 'One planning round. When every human seat is Ready, AI acts and the epoch advances.',
    migrations:
        'How many wallets the team can still migrate this epoch. Planned (not yet migrated) wallets reserve a slot. The cap resets when the epoch advances.',
    quantum:
        'Toy quantum pressure toward Q-Day. Shor breaks exposed Schnorr/ECDSA keys; unmigrated wallets lose value as this climbs. Warning-sign stills under this meter are illustrative scenarios — teaching only.',
    blockBytes: 'Migration budget remaining this epoch. Larger post-quantum signatures spend more bytes.',
    migrated:
        'Portfolio value already migrated to a post-quantum scheme versus total. Migrate every wallet to end the run early and raise your speed score.',
    timer: 'Planning countdown. When it hits zero you are marked Ready automatically.'
} as const;

export const ACTION_TIPS = {
    migrate:
        'Spend block bytes to carry out the planned scheme on the selected wallet. Choosing a scheme only plans — Migrate applies it.',
    research:
        'Security Researcher only: spend from the shared research pool to raise scheme health. Health is a TOY teaching meter, not real assurance.',
    claim: 'Claim a wallet for this epoch so only you can migrate it — avoids teammate collisions.',
    boost: 'Node Operator only: once per epoch, add relay bytes to the shared block budget.',
    shield: 'Wallet Owner only: once per epoch, shield a wallet so the next Shor pass skips it.',
    ping: 'Send a preset ping so teammates see your intent without free-text chat.',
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
    'Recent epoch events: migrations, research, quantum pressure, illustrative Q-Day warning signs, fee spikes, and other TOY story beats.';

export const SCHEME_TIPS: Record<SchemeId, string> = {
    schnorr:
        'Today’s BIP-340 baseline (64 B sig / 32 B pk). Shor breaks Schnorr/ECDSA once a public key is exposed. Migrate away before Q-Day.',
    'slh-dsa': `${schemeDisplayName('slh-dsa')} — set SLH-DSA-128s (FIPS 205): 7,856 B sig / 32 B pk. Same scheme as SPHINCS+. Conservative hash-based and stateless. Strong cold-vault fit.`,
    shrincs:
        'Draft BIP: stateful 548–4,619 B; fallback ~5,777 B after a bad restore (figures may change). Track tickets carefully.',
    'ml-dsa': `${schemeDisplayName('ml-dsa')} — set ML-DSA-44 (FIPS 204): 2,420 B sig / 1,312 B pk. Same scheme as Dilithium. Solid all-rounder for hot wallets and treasuries. No ticket state.`,
    falcon: `${schemeDisplayName('falcon')} — set Falcon-512 (FIPS 206 pending): 666 B sig / 897 B pk. Same scheme; Falcon is the common name. Smallest NIST lattice option here; harder to implement correctly.`
};

export const SCHEME_HEALTH_TIP =
    'Scheme health (0–100). Research raises it. TOY meter for team readiness — not a real security rating.';

/** Tooltip for wallet “Exposed at Q≥n” badges. */
export const EXPOSURE_BADGE_TIP =
    'In real Bitcoin, exposure means a revealed public key (P2PK, reused addresses, Taproot key path) that Shor can attack. Roughly 6–7M BTC is estimated exposed. This badge’s Q≥n threshold is a toy model only.';

export const ARCHETYPE_TIPS: Record<Archetype, string> = {
    'cold-vault': `Offline long-term storage. Prefers conservative, large hash signatures (${schemeDisplayName('slh-dsa')}).`,
    'hardware-wallet': 'Device-held keys. Likes smaller stateful hash signatures when tickets are tracked (SHRINCS).',
    'exchange-hot': `Online high-throughput wallet. Prefers lattice standards with no state (${schemeDisplayName('ml-dsa')}).`,
    lightning: `Payment-channel style: wants compact NIST lattice signatures (${schemeDisplayName('falcon')}).`,
    'multisig-treasury': `Shared control treasury. Prefers robust lattice schemes (${schemeDisplayName('ml-dsa')}).`
};

export const ROLE_TIPS: Record<CoopRole, string> = {
    'hardware-lead':
        'Cold vault & hardware migrations cost 20% fewer block bytes. Claim wallets and migrate like teammates.',
    'node-operator':
        'Once per epoch, relay-boost the shared block budget (+2,000 B). Best when a good-fit scheme is just out of reach.',
    'security-researcher':
        'Only this role can Research. Spend the shared pool to raise scheme health before low-health costs bite.',
    'wallet-owner':
        'Once per epoch, shield a wallet from the next Shor-loss pass. Use it when exposure is about to drain value.'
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
