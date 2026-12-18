import type { SeededRandom } from '../random/seededRandom';
import type { CoopState, EpochEvent, WarningId } from './types';

export type { WarningId };

export type WarningActId = 'academic' | 'infrastructure' | 'onchain' | 'protocol';

export interface WarningSign {
    id: WarningId;
    act: WarningActId;
    /** 0–3 act order. */
    actIndex: number;
    /** Order within the full deck (and within the act). */
    order: number;
    headline: string;
    body: string;
    watchFor: string;
    imagePath: string;
}

export const WARNING_ACTS: Record<
    WarningActId,
    { id: WarningActId; index: number; label: string; shortLabel: string }
> = {
    academic: {
        id: 'academic',
        index: 0,
        label: 'Academic & AI research',
        shortLabel: 'Research'
    },
    infrastructure: {
        id: 'infrastructure',
        index: 1,
        label: 'Web2 & infrastructure',
        shortLabel: 'Infrastructure'
    },
    onchain: {
        id: 'onchain',
        index: 2,
        label: 'On-chain & markets',
        shortLabel: 'On-chain'
    },
    protocol: {
        id: 'protocol',
        index: 3,
        label: 'Bitcoin governance',
        shortLabel: 'Protocol'
    }
};

/** Progress of quantumLevel / qDayThreshold that unlocks each act (inclusive). */
const ACT_UNLOCK_THRESHOLDS = [0, 0.28, 0.52, 0.78] as const;

/** Chance to linger (quiet epoch or extra card in current act) instead of advancing. */
const LINGER_CHANCE = 0.35;

export const WARNING_SIGNS: readonly WarningSign[] = [
    {
        id: 'key-breaking-records',
        act: 'academic',
        actIndex: 0,
        order: 0,
        headline: 'Shorter key-breaking records',
        body: 'A lab claims a quantum record on a tiny test curve. The headline says “Bitcoin next.” A small demonstration does not tell us when a machine could forge a Bitcoin spend.',
        watchFor: 'Independent replication and a clear account of what the hardware actually did.',
        imagePath: '/images/warnings/key-breaking-records.jpg'
    },
    {
        id: 'logical-qubit-leaps',
        act: 'academic',
        actIndex: 0,
        order: 1,
        headline: 'Logical qubit & error-correction leaps',
        body: 'A team keeps error-corrected qubits working together for longer. The count alone is not a countdown: the machine also needs to run enough operations reliably and quickly.',
        watchFor: 'Measured error rates and sustained computations, not just a bigger qubit count.',
        imagePath: '/images/warnings/logical-qubit-leaps.jpg'
    },
    {
        id: 'ai-curve-shortcuts',
        act: 'academic',
        actIndex: 0,
        order: 2,
        headline: 'AI proofs & non-quantum shortcuts',
        body: 'If AI systems find structural weaknesses in standard curves (NIST P-256, secp256k1) or related proof systems, cryptographers and agencies may urge immediate migration even without a large quantum machine.',
        watchFor: 'Coordinated disclosures from AI labs, cryptographers, and standards bodies urging urgent migration.',
        imagePath: '/images/warnings/ai-curve-shortcuts.jpg'
    },
    {
        id: 'emergency-cert-deprecation',
        act: 'infrastructure',
        actIndex: 1,
        order: 3,
        headline: 'Emergency certificate revocations',
        body: 'A browser vendor retires an old signature type early. A browser update can change which certificates it accepts. A Bitcoin wallet update alone cannot change which spends the network accepts.',
        watchFor: 'The reason for the change. A precaution is not evidence of a quantum forgery.',
        imagePath: '/images/warnings/emergency-cert-deprecation.jpg'
    },
    {
        id: 'harvest-now-decrypt-later',
        act: 'infrastructure',
        actIndex: 1,
        order: 4,
        headline: '“Harvest now, decrypt later” leaks',
        body: 'Old private messages appear online. Were they recovered from intercepted traffic or a forgotten backup? Either way, Bitcoin payments are already public. The danger here is a forged signature, not someone reading the payment.',
        watchFor: 'Independent evidence of how the messages leaked.',
        imagePath: '/images/warnings/harvest-now-decrypt-later.jpg'
    },
    {
        id: 'canary-wallets-moving',
        act: 'onchain',
        actIndex: 2,
        order: 5,
        headline: 'Canary wallets & forgotten dust moving',
        body: 'An early pay-to-public-key (P2PK) reward moves after years of silence. Its public key was visible the whole time. But a valid signature alone cannot tell you whether an owner returned, a backup leaked or a forgery occurred.',
        watchFor: 'Independent checks on who could have signed. Dormant does not mean lost.',
        imagePath: '/images/warnings/canary-wallets-moving.jpg'
    },
    {
        id: 'exposed-key-consolidation',
        act: 'onchain',
        actIndex: 2,
        order: 6,
        headline: 'Spike in exposed-key consolidation',
        body: 'A fund moves old P2PK coins to fresh Taproot (P2TR) addresses. Did it hide its keys? No. Even a brand-new Taproot payment publishes an output key, whether or not the owner plans to spend by script.',
        watchFor:
            'What the new output reveals. A fresh P2WPKH payment shows a hash instead, if the key has never been disclosed.',
        imagePath: '/images/warnings/exposed-key-consolidation.jpg'
    },
    {
        id: 'mempool-front-running',
        act: 'onchain',
        actIndex: 2,
        order: 7,
        headline: 'Mempool front-running & fee anomalies',
        body: 'Two payments share one fresh P2WPKH address. Broadcasting a spend of the first reveals the public key before confirmation. The wait varies. Even after that spend confirms, the second payment still has a visible key.',
        watchFor:
            'The difference between a short wait for confirmation and long exposure of funds left behind. Fee bumps alone do not prove forgery.',
        imagePath: '/images/warnings/mempool-front-running.jpg'
    },
    {
        id: 'emergency-soft-fork',
        act: 'protocol',
        actIndex: 3,
        order: 8,
        headline: 'Hide the key or change the signature?',
        body: 'Your team wants time to upgrade. Draft BIP 360 proposes P2MR: publish a script-tree root instead of a Taproot output key. That can limit long exposure, but spending can still reveal a classical key. P2MR adds no post-quantum signature by itself.',
        watchFor: 'Separate decisions about output design and signature rules. A proposal is not activation.',
        imagePath: '/images/warnings/emergency-soft-fork.jpg'
    },
    {
        id: 'burn-vs-freeze',
        act: 'protocol',
        actIndex: 3,
        order: 9,
        headline: 'Who gets locked out?',
        body: 'Two owners miss a proposed deadline. Draft BIP 361 would eventually require more than an old signature. One owner kept extra wallet evidence; the other has only the old key. A rescue rule might help one but strand the other.',
        watchFor:
            'Alternatives such as slowing old P2PK withdrawals. A limit buys time but cannot identify the owner. No deadline is agreed.',
        imagePath: '/images/warnings/burn-vs-freeze.jpg'
    }
] as const;

const BY_ID = new Map(WARNING_SIGNS.map(sign => [sign.id, sign]));

export function getWarningSign(id: WarningId): WarningSign {
    const sign = BY_ID.get(id);
    if (!sign) throw new Error(`Unknown warning id: ${id}`);
    return sign;
}

export function warningLogDetail(sign: WarningSign): string {
    const act = WARNING_ACTS[sign.act];
    return `${act.shortLabel}: ${sign.headline}`;
}

export function warningsSeen(state: CoopState): WarningId[] {
    const ids: WarningId[] = [];
    for (const entry of state.log) {
        if (entry.kind === 'warning' && entry.warningId) {
            ids.push(entry.warningId);
        }
    }
    return ids;
}

export function highestActSeen(seen: readonly WarningId[]): number {
    let max = -1;
    for (const id of seen) {
        const sign = BY_ID.get(id);
        if (sign && sign.actIndex > max) max = sign.actIndex;
    }
    return max;
}

export function unlockedActIndex(quantumLevel: number, qDayThreshold: number): number {
    if (qDayThreshold <= 0) return WARNING_ACTS.protocol.index;
    const progress = quantumLevel / qDayThreshold;
    let unlocked = 0;
    for (let i = 0; i < ACT_UNLOCK_THRESHOLDS.length; i++) {
        if (progress >= ACT_UNLOCK_THRESHOLDS[i]!) unlocked = i;
    }
    return unlocked;
}

/**
 * Pick the next illustrative Q-Day warning for this epoch, or null for a quiet tick.
 * Mutates nothing; caller appends the log entry. Deterministic given `random` + state.
 * Never opens act N+1 before act N has shown at least one card.
 */
export function drawWarning(state: CoopState, random: SeededRandom): WarningSign | null {
    const seen = warningsSeen(state);
    const unlocked = unlockedActIndex(state.quantumLevel, state.qDayThreshold);
    const highestSeen = highestActSeen(seen);
    const mustAdvance = unlocked > highestSeen + 1 || state.quantumLevel >= state.qDayThreshold - 1;
    let target = Math.min(unlocked, highestSeen + 1);
    if (!mustAdvance && random.next() < LINGER_CHANCE) {
        if (random.next() < 0.5) return null;
        target = Math.max(0, highestSeen);
    }
    const choices = WARNING_SIGNS.filter(sign => sign.actIndex === target && !seen.includes(sign.id));
    return choices.length ? random.pick(choices) : null;
}

export function warningEvent(state: CoopState, sign: WarningSign): EpochEvent {
    return {
        epoch: state.epoch,
        kind: 'warning',
        warningId: sign.id,
        detail: warningLogDetail(sign)
    };
}
