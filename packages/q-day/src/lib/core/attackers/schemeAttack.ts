import { schemeDisplayName } from '../displayNames';
import { toyHash } from '../hash/toyHash';
import { SeededRandom } from '../random/seededRandom';
import { SCHNORR_ORDER, schnorrPublicFromSecret, schnorrScheme } from '../schemes/schnorr';
import { averageSecretEstimate, mlDsaScheme, type MlDsaSignature, type Vec2 } from '../schemes/mlDsa';
import { FALCON_GOOD_BASIS, FALCON_PUBLIC_BASIS } from '../schemes/falcon';
import type { SchemeId, ToyDial } from '../types';
import { DEFAULT_TOY_DIAL } from '../types';
import { forgeableMessages, generateWotsKeys, minimumRevealedPositions, signWots } from '../wots';

export type AttackBotId = 'shor' | 'grover' | 'reuse' | 'lattice' | 'brute' | 'averaging';

export const ATTACK_SCHEME_LABELS: Record<SchemeId, string> = {
    schnorr: schemeDisplayName('schnorr'),
    'slh-dsa': schemeDisplayName('slh-dsa'),
    shrincs: schemeDisplayName('shrincs'),
    'ml-dsa': schemeDisplayName('ml-dsa'),
    falcon: schemeDisplayName('falcon')
};

export type AttackVisual =
    | { kind: 'idle'; schemeLabel: string }
    | {
          kind: 'shor';
          applicable: boolean;
          publicPoint: number;
          scalar: number;
          candidatePoint: number;
          matched: boolean;
      }
    | {
          kind: 'search';
          label: string;
          candidate: number;
          targetLabel: string;
          matched: boolean;
          space: number;
          recent: number[];
      }
    | {
          kind: 'reuse';
          applicable: boolean;
          digitsA: number[];
          digitsB: number[];
          mins: number[];
          forgeable: number[];
      }
    | {
          kind: 'lattice';
          applicable: boolean;
          dimension: number;
          vectors: Array<[number, number]>;
          shortened: boolean;
      }
    | {
          kind: 'average';
          applicable: boolean;
          points: Array<[number, number]>;
          estimate: [number, number];
          secret: [number, number];
          rejectionEnabled: boolean;
          samples: number;
      }
    | { kind: 'note'; text: string };

export interface AttackFrame {
    detail: string;
    progress: number;
    visual: AttackVisual;
}

export interface SchemeAttackTrace {
    bot: AttackBotId;
    schemeId: SchemeId;
    forged: boolean;
    cost: number;
    summary: string;
    frames: AttackFrame[];
}

export interface SchemeAttackOptions {
    bot: AttackBotId;
    schemeId: SchemeId;
    dial?: ToyDial;
    rejectionEnabled?: boolean;
}

const DEMO_ATTACK_SEEDS = {
    shor: 5,
    reuse: 3,
    lattice: 2,
    averaging: 2
} as const;

function isHashScheme(schemeId: SchemeId): boolean {
    return schemeId === 'slh-dsa' || schemeId === 'shrincs';
}

function isLatticeScheme(schemeId: SchemeId): boolean {
    return schemeId === 'ml-dsa' || schemeId === 'falcon';
}

function schemeLabel(schemeId: SchemeId): string {
    return ATTACK_SCHEME_LABELS[schemeId];
}

function blockedTrace(
    bot: AttackBotId,
    schemeId: SchemeId,
    cost: number,
    summary: string,
    frames: AttackFrame[]
): SchemeAttackTrace {
    return { bot, schemeId, forged: false, cost, summary, frames };
}

function buildShor(schemeId: SchemeId): SchemeAttackTrace {
    const keys = schnorrScheme.generateKeys(new SeededRandom(DEMO_ATTACK_SEEDS.shor));
    const publicPoint = keys.publicKey.point;
    if (schemeId !== 'schnorr') {
        const frames: AttackFrame[] = [];
        for (let scalar = 1; scalar <= 8; scalar++) {
            const candidatePoint = schnorrPublicFromSecret(scalar);
            frames.push({
                detail: `try s=${scalar}: ${schemeLabel(schemeId)} has no public point g^s to match (checked ${candidatePoint})`,
                progress: scalar / 8,
                visual: {
                    kind: 'shor',
                    applicable: false,
                    publicPoint,
                    scalar,
                    candidatePoint,
                    matched: false
                }
            });
        }
        frames.push({
            detail: `Shor needs a discrete-log public key. ${schemeLabel(schemeId)} does not publish g^s, so the secret stays hidden.`,
            progress: 1,
            visual: { kind: 'note', text: `No discrete-log target on ${schemeLabel(schemeId)}` }
        });
        return blockedTrace('shor', schemeId, 1, frames[frames.length - 1]!.detail, frames);
    }

    const frames: AttackFrame[] = [];
    let secret: number | null = null;
    for (let scalar = 1; scalar <= SCHNORR_ORDER; scalar++) {
        const candidatePoint = schnorrPublicFromSecret(scalar);
        const matched = candidatePoint === publicPoint;
        frames.push({
            detail: `try s=${scalar}: g^s = ${candidatePoint} vs public ${publicPoint}${matched ? ' — match' : ''}`,
            progress: scalar / SCHNORR_ORDER,
            visual: { kind: 'shor', applicable: true, publicPoint, scalar, candidatePoint, matched }
        });
        if (matched) {
            secret = scalar;
            break;
        }
    }
    const forged = secret !== null;
    const summary = forged ? `Recovered Schnorr secret s=${secret}` : 'Shor search exhausted the tiny group';
    frames.push({
        detail: summary,
        progress: 1,
        visual: {
            kind: 'shor',
            applicable: true,
            publicPoint,
            scalar: secret ?? SCHNORR_ORDER,
            candidatePoint: publicPoint,
            matched: forged
        }
    });
    return { bot: 'shor', schemeId, forged, cost: 1, summary, frames };
}

function buildGrover(schemeId: SchemeId, dial: ToyDial): SchemeAttackTrace {
    const space = 1 << dial.hashBits;
    const quantum = Math.max(1, Math.ceil(Math.sqrt(space)));
    const cost = quantum;
    if (!isHashScheme(schemeId)) {
        const frames: AttackFrame[] = [];
        for (let tries = 1; tries <= Math.min(quantum, 6); tries++) {
            const candidate = toyHash(dial.hashBits, 'grover-miss', schemeId, tries);
            frames.push({
                detail: `Grover probe ${tries}: hash candidate ${candidate} does not unlock ${schemeLabel(schemeId)}`,
                progress: tries / Math.min(quantum, 6),
                visual: {
                    kind: 'search',
                    label: 'Grover hash search',
                    candidate,
                    targetLabel: 'hash preimage',
                    matched: false,
                    space,
                    recent: [candidate]
                }
            });
        }
        const summary = `Grover searches hash preimages. ${schemeLabel(schemeId)} is not broken by that hash search.`;
        frames.push({
            detail: summary,
            progress: 1,
            visual: { kind: 'note', text: summary }
        });
        return blockedTrace('grover', schemeId, cost, summary, frames);
    }

    const target = toyHash(dial.hashBits, 'grover-target', schemeId);
    const frames: AttackFrame[] = [];
    for (let tries = 1; tries <= quantum; tries++) {
        const candidate = tries === quantum ? target : toyHash(dial.hashBits, 'grover-try', schemeId, tries);
        const matched = tries === quantum;
        frames.push({
            detail: `Grover try ${tries}/${quantum}: candidate ${candidate}${matched ? ` matches hash target ${target}` : ''}`,
            progress: tries / quantum,
            visual: {
                kind: 'search',
                label: 'Grover hash search',
                candidate,
                targetLabel: `target ${target}`,
                matched,
                space,
                recent: [candidate]
            }
        });
    }
    const summary = `Grover found the ${schemeLabel(schemeId)} hash target ${target} in ${quantum} quantum tries`;
    frames.push({
        detail: summary,
        progress: 1,
        visual: {
            kind: 'search',
            label: 'Grover hash search',
            candidate: target,
            targetLabel: `target ${target}`,
            matched: true,
            space,
            recent: [target]
        }
    });
    return { bot: 'grover', schemeId, forged: true, cost, summary, frames };
}

function buildReuse(schemeId: SchemeId): SchemeAttackTrace {
    const wots = generateWotsKeys(new SeededRandom(DEMO_ATTACK_SEEDS.reuse), 4);
    const first = signWots(wots.secret, 'a');
    const second = signWots(wots.secret, 'b');
    const mins = minimumRevealedPositions([first, second]);
    const forgeable = forgeableMessages([first, second], 4);
    const applicable = isHashScheme(schemeId);

    const frames: AttackFrame[] = [
        {
            detail: `signature A digits [${first.digits.join(', ')}]`,
            progress: 0.25,
            visual: {
                kind: 'reuse',
                applicable,
                digitsA: first.digits,
                digitsB: second.digits,
                mins,
                forgeable: []
            }
        },
        {
            detail: `signature B digits [${second.digits.join(', ')}] on the same one-time key`,
            progress: 0.5,
            visual: {
                kind: 'reuse',
                applicable,
                digitsA: first.digits,
                digitsB: second.digits,
                mins,
                forgeable: []
            }
        },
        {
            detail: `lowest revealed rungs [${mins.join(', ')}]`,
            progress: 0.75,
            visual: {
                kind: 'reuse',
                applicable,
                digitsA: first.digits,
                digitsB: second.digits,
                mins,
                forgeable: applicable ? forgeable : []
            }
        }
    ];

    if (!applicable) {
        const summary = `Reuse forges one-time hash ladders. ${schemeLabel(schemeId)} does not reveal WOTS rungs, so overlapping signatures do not apply.`;
        frames.push({
            detail: summary,
            progress: 1,
            visual: { kind: 'note', text: summary }
        });
        return blockedTrace('reuse', schemeId, 1, summary, frames);
    }

    const forged = forgeable.length > 1;
    const summary = forged
        ? `Reuse overlap forges ${forgeable.length} digests: [${forgeable.join(', ')}]`
        : 'Reuse overlap was not enough to forge another digest';
    frames.push({
        detail: summary,
        progress: 1,
        visual: {
            kind: 'reuse',
            applicable: true,
            digitsA: first.digits,
            digitsB: second.digits,
            mins,
            forgeable
        }
    });
    return { bot: 'reuse', schemeId, forged, cost: 1, summary, frames };
}

function latticeVectors(schemeId: SchemeId, shortened: boolean): Array<[number, number]> {
    if (schemeId === 'falcon') {
        return shortened
            ? [
                  [FALCON_GOOD_BASIS[0][0], FALCON_GOOD_BASIS[0][1]],
                  [FALCON_GOOD_BASIS[1][0], FALCON_GOOD_BASIS[1][1]]
              ]
            : [
                  [FALCON_PUBLIC_BASIS[0][0], FALCON_PUBLIC_BASIS[0][1]],
                  [FALCON_PUBLIC_BASIS[1][0], FALCON_PUBLIC_BASIS[1][1]]
              ];
    }
    const keys = mlDsaScheme.generateKeys(new SeededRandom(DEMO_ATTACK_SEEDS.lattice), DEFAULT_TOY_DIAL);
    const matrix = keys.publicKey.matrix;
    if (!shortened) {
        return [
            [matrix[0][0] % 13, matrix[0][1] % 13],
            [matrix[1][0] % 13, matrix[1][1] % 13]
        ];
    }
    return [
        [keys.secret.secretVector[0], keys.secret.secretVector[1]],
        [keys.secret.errorVector[0] || 1, keys.secret.errorVector[1] || -1]
    ];
}

function buildLattice(schemeId: SchemeId, dial: ToyDial): SchemeAttackTrace {
    const dimension = dial.lattice.dimension;
    const cost = dimension <= 2 ? 1 : Math.pow(2, Math.max(0, dimension - 2));
    if (!isLatticeScheme(schemeId)) {
        const summary = `Lattice reduction needs a lattice basis. ${schemeLabel(schemeId)} has none.`;
        const frames: AttackFrame[] = [
            {
                detail: `look for a public basis on ${schemeLabel(schemeId)}`,
                progress: 0.5,
                visual: {
                    kind: 'lattice',
                    applicable: false,
                    dimension,
                    vectors: [
                        [4, 1],
                        [1, 3]
                    ],
                    shortened: false
                }
            },
            {
                detail: summary,
                progress: 1,
                visual: { kind: 'note', text: summary }
            }
        ];
        return blockedTrace('lattice', schemeId, cost, summary, frames);
    }

    const start = latticeVectors(schemeId, false);
    const frames: AttackFrame[] = [
        {
            detail: `public basis (${start[0]![0]}, ${start[0]![1]}) and (${start[1]![0]}, ${start[1]![1]})`,
            progress: 0.2,
            visual: { kind: 'lattice', applicable: true, dimension, vectors: start, shortened: false }
        },
        {
            detail: `subtract combinations to shorten vectors at dimension ${dimension}`,
            progress: 0.45,
            visual: {
                kind: 'lattice',
                applicable: true,
                dimension,
                vectors: [
                    [start[0]![0] - start[1]![0], start[0]![1] - start[1]![1]],
                    [start[1]![0], start[1]![1]]
                ],
                shortened: false
            }
        }
    ];

    if (dimension > 2) {
        const summary = `Lattice cost explodes at dim=${dimension}; the short basis stays hidden`;
        frames.push({
            detail: summary,
            progress: 1,
            visual: { kind: 'lattice', applicable: true, dimension, vectors: start, shortened: false }
        });
        return blockedTrace('lattice', schemeId, cost, summary, frames);
    }

    const short = latticeVectors(schemeId, true);
    const summary = `Recovered short ${schemeLabel(schemeId)} basis (${short[0]![0]}, ${short[0]![1]}), (${short[1]![0]}, ${short[1]![1]})`;
    frames.push({
        detail: `short vectors (${short[0]![0]}, ${short[0]![1]}) and (${short[1]![0]}, ${short[1]![1]})`,
        progress: 0.8,
        visual: { kind: 'lattice', applicable: true, dimension, vectors: short, shortened: true }
    });
    frames.push({
        detail: summary,
        progress: 1,
        visual: { kind: 'lattice', applicable: true, dimension, vectors: short, shortened: true }
    });
    return { bot: 'lattice', schemeId, forged: true, cost, summary, frames };
}

function buildBrute(schemeId: SchemeId, dial: ToyDial): SchemeAttackTrace {
    const bits = dial.hashBits;
    const space = 1 << bits;
    const cost = space;

    if (isLatticeScheme(schemeId)) {
        const frames: AttackFrame[] = [];
        for (let candidate = 0; candidate < Math.min(space, 12); candidate++) {
            frames.push({
                detail: `try hash candidate ${candidate}: no lattice secret matches`,
                progress: (candidate + 1) / Math.min(space, 12),
                visual: {
                    kind: 'search',
                    label: 'Brute-force search',
                    candidate,
                    targetLabel: 'lattice secret',
                    matched: false,
                    space,
                    recent: frames
                        .map(frame => (frame.visual.kind === 'search' ? frame.visual.candidate : 0))
                        .concat(candidate)
                }
            });
        }
        const summary = `Brute force walks a small hash table. ${schemeLabel(schemeId)} secrets are lattice vectors, so this search does not forge.`;
        frames.push({ detail: summary, progress: 1, visual: { kind: 'note', text: summary } });
        return blockedTrace('brute', schemeId, cost, summary, frames);
    }

    if (schemeId === 'schnorr') {
        const keys = schnorrScheme.generateKeys(new SeededRandom(DEMO_ATTACK_SEEDS.shor));
        const publicPoint = keys.publicKey.point;
        const frames: AttackFrame[] = [];
        let secret: number | null = null;
        for (let scalar = 1; scalar <= SCHNORR_ORDER; scalar++) {
            const candidatePoint = schnorrPublicFromSecret(scalar);
            const matched = candidatePoint === publicPoint;
            if (scalar <= 24 || matched || scalar === SCHNORR_ORDER) {
                frames.push({
                    detail: `classical try s=${scalar}: g^s = ${candidatePoint} vs public ${publicPoint}`,
                    progress: scalar / SCHNORR_ORDER,
                    visual: {
                        kind: 'search',
                        label: 'Classical group search',
                        candidate: scalar,
                        targetLabel: `public ${publicPoint}`,
                        matched,
                        space: SCHNORR_ORDER,
                        recent: [scalar]
                    }
                });
            }
            if (matched) {
                secret = scalar;
                break;
            }
        }
        const forged = secret !== null;
        const summary = forged
            ? `Classical search recovered tiny-group secret s=${secret}`
            : 'Classical search exhausted the tiny group';
        frames.push({
            detail: summary,
            progress: 1,
            visual: {
                kind: 'search',
                label: 'Classical group search',
                candidate: secret ?? SCHNORR_ORDER,
                targetLabel: `public ${publicPoint}`,
                matched: forged,
                space: SCHNORR_ORDER,
                recent: [secret ?? SCHNORR_ORDER]
            }
        });
        return { bot: 'brute', schemeId, forged, cost: SCHNORR_ORDER, summary, frames };
    }

    const target = bits === 4 ? 7 : Math.max(1, Math.min(space - 1, Math.floor(space * 0.65)));
    const frames: AttackFrame[] = [];
    for (let candidate = 0; candidate < space; candidate++) {
        const matched = candidate === target;
        const show =
            space <= 20 ||
            candidate < 8 ||
            matched ||
            candidate === space - 1 ||
            candidate % Math.ceil(space / 16) === 0;
        if (show) {
            frames.push({
                detail: `try hash value ${candidate}${matched ? ` — matches target ${target}` : ''}`,
                progress: (candidate + 1) / space,
                visual: {
                    kind: 'search',
                    label: 'Brute-force hash search',
                    candidate,
                    targetLabel: `target ${target}`,
                    matched,
                    space,
                    recent: [candidate]
                }
            });
        }
        if (matched) break;
    }
    const summary = `Brute force found ${schemeLabel(schemeId)} hash target ${target}`;
    frames.push({
        detail: summary,
        progress: 1,
        visual: {
            kind: 'search',
            label: 'Brute-force hash search',
            candidate: target,
            targetLabel: `target ${target}`,
            matched: true,
            space,
            recent: [target]
        }
    });
    return { bot: 'brute', schemeId, forged: true, cost, summary, frames };
}

function collectMlDsa(rejectionEnabled: boolean, count: number) {
    const dial = {
        ...DEFAULT_TOY_DIAL,
        lattice: { ...DEFAULT_TOY_DIAL.lattice, rejectionEnabled }
    };
    const keys = mlDsaScheme.generateKeys(new SeededRandom(DEMO_ATTACK_SEEDS.averaging), dial);
    const samples: Array<{ challenge: number; response: Vec2 }> = [];
    const random = new SeededRandom(100);
    for (let index = 0; index < count; index++) {
        const signed = mlDsaScheme.sign(keys.secret, `x${index}`, random);
        const signature = signed.signature as MlDsaSignature;
        samples.push({ challenge: signature.challenge, response: signature.response });
    }
    return { samples, secret: keys.secret.secretVector };
}

function buildAveraging(schemeId: SchemeId, rejectionEnabled: boolean): SchemeAttackTrace {
    const sampleCount = 150;
    if (schemeId !== 'ml-dsa') {
        const summary =
            schemeId === 'falcon'
                ? `Averaging targets ${schemeDisplayName('ml-dsa')} responses. ${schemeDisplayName('falcon')} uses a different sampler, so this leak does not apply.`
                : `Averaging needs ${schemeDisplayName('ml-dsa')} response samples. ${schemeLabel(schemeId)} does not publish that cloud.`;
        const frames: AttackFrame[] = [
            {
                detail: `collect responses from ${schemeLabel(schemeId)}`,
                progress: 0.5,
                visual: {
                    kind: 'average',
                    applicable: false,
                    points: [],
                    estimate: [0, 0],
                    secret: [0, 0],
                    rejectionEnabled,
                    samples: 0
                }
            },
            { detail: summary, progress: 1, visual: { kind: 'note', text: summary } }
        ];
        return blockedTrace('averaging', schemeId, sampleCount, summary, frames);
    }

    const { samples, secret } = collectMlDsa(rejectionEnabled, sampleCount);
    const frames: AttackFrame[] = [];
    for (let count = 10; count <= sampleCount; count += 10) {
        const slice = samples.slice(0, count);
        const estimate = averageSecretEstimate(slice);
        frames.push({
            detail: `average ${count} responses → estimate (${estimate[0].toFixed(2)}, ${estimate[1].toFixed(2)})`,
            progress: count / sampleCount,
            visual: {
                kind: 'average',
                applicable: true,
                points: slice.map(sample => [sample.response[0], sample.response[1]]),
                estimate: [estimate[0], estimate[1]],
                secret: [secret[0], secret[1]],
                rejectionEnabled,
                samples: count
            }
        });
    }
    const estimate = averageSecretEstimate(samples);
    const distance = Math.hypot(estimate[0] - secret[0], estimate[1] - secret[1]);
    const forged = !rejectionEnabled && distance < 1;
    const summary = forged
        ? `Averaging recovered the ${schemeDisplayName('ml-dsa')} secret near (${estimate[0].toFixed(2)}, ${estimate[1].toFixed(2)})`
        : `Averaging estimate (${estimate[0].toFixed(2)}, ${estimate[1].toFixed(2)}) stays away from the secret (distance ${distance.toFixed(2)})`;
    frames.push({
        detail: summary,
        progress: 1,
        visual: {
            kind: 'average',
            applicable: true,
            points: samples.map(sample => [sample.response[0], sample.response[1]]),
            estimate: [estimate[0], estimate[1]],
            secret: [secret[0], secret[1]],
            rejectionEnabled,
            samples: sampleCount
        }
    });
    return { bot: 'averaging', schemeId, forged, cost: sampleCount, summary, frames };
}

export function buildSchemeAttack(options: SchemeAttackOptions): SchemeAttackTrace {
    const dial = options.dial ?? DEFAULT_TOY_DIAL;
    const rejectionEnabled = options.rejectionEnabled ?? false;
    if (options.bot === 'shor') return buildShor(options.schemeId);
    if (options.bot === 'grover') return buildGrover(options.schemeId, dial);
    if (options.bot === 'reuse') return buildReuse(options.schemeId);
    if (options.bot === 'lattice') return buildLattice(options.schemeId, dial);
    if (options.bot === 'brute') return buildBrute(options.schemeId, dial);
    return buildAveraging(options.schemeId, rejectionEnabled);
}

export function idleAttackVisual(schemeId: SchemeId): AttackVisual {
    return { kind: 'idle', schemeLabel: schemeLabel(schemeId) };
}
