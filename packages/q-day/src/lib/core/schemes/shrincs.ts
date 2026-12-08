import { toyHash } from '../hash/toyHash';
import type { SeededRandom } from '../random/seededRandom';
import {
    generateWotsKeys,
    messageToDigits,
    recoverWotsPublic,
    signWots,
    type WotsPublic,
    type WotsSecret,
    type WotsSignature
} from '../wots';
import { slhDsaScheme, type SlhDsaPublicKey, type SlhDsaSecret, type SlhDsaSignature } from './slhDsa';
import type { SignaturePart, ToyDial, ToySignatureScheme, ToySizes } from '../types';
import { DEFAULT_TOY_DIAL } from '../types';
import { caterpillarAuthPath, caterpillarRoot, verifyCaterpillarPath } from './shrincsTree';

export type WalletPolicy = 'naive' | 'careful';

export interface ShrincsPublicKey {
    bits: number;
    combinedRoot: number;
    statefulRoot: number;
    statelessPublic: SlhDsaPublicKey;
}

export interface ShrincsDeviceState {
    nextTicket: number;
    stateTrusted: boolean;
    policy: WalletPolicy;
}

export interface ShrincsSecret {
    bits: number;
    ticketCount: number;
    ticketSecrets: WotsSecret[];
    ticketPublics: WotsPublic[];
    device: ShrincsDeviceState;
    statelessSecret: SlhDsaSecret;
    statefulRoot: number;
}

export type ShrincsSignature =
    | {
          kind: 'stateful';
          ticketIndex: number;
          wotsSignature: WotsSignature;
          authPath: number[];
      }
    | {
          kind: 'fallback';
          statelessSignature: SlhDsaSignature;
          statefulRoot: number;
      };

function leafHash(bits: number, publicKey: WotsPublic): number {
    return toyHash(bits, 'ticket-pk', ...publicKey.chainEnds);
}

function sameDigits(left: number[], right: number[]): boolean {
    if (left.length !== right.length) return false;
    return left.every((value, index) => value === right[index]);
}

export function restoreFromBackup(secret: ShrincsSecret, policy: WalletPolicy): ShrincsSecret {
    if (policy === 'naive') {
        return {
            ...secret,
            device: { nextTicket: 0, stateTrusted: true, policy: 'naive' }
        };
    }
    return {
        ...secret,
        device: {
            nextTicket: secret.device.nextTicket,
            stateTrusted: false,
            policy: 'careful'
        }
    };
}

export const shrincsScheme: ToySignatureScheme<ShrincsPublicKey, ShrincsSecret, ShrincsSignature> = {
    id: 'shrincs',
    simplifiedNotes: [
        'Toy unbalanced ticket tree plus SLH-DSA fallback.',
        'Real SHRINCS (draft BIP 2026): PK 48 B, stateful 548-4619 B, fallback 5777 B.'
    ],
    generateKeys(random, dial: ToyDial = DEFAULT_TOY_DIAL) {
        return generateShrincs(random, dial);
    },
    sign(secret, message, random) {
        return signShrincs(secret, message, random);
    },
    verify(publicKey, message, signature) {
        return verifyShrincs(publicKey, message, signature);
    },
    describeSignature(signature): SignaturePart[] {
        if (signature.kind === 'fallback') {
            return [{ label: 'kind', value: 'fallback' }];
        }
        return [
            { label: 'kind', value: 'stateful' },
            { label: 'ticketIndex', value: String(signature.ticketIndex) }
        ];
    },
    measureSizes(signature): ToySizes {
        if (signature.kind === 'fallback') {
            return { signatureUnits: 64, publicKeyUnits: 1 };
        }
        return {
            signatureUnits: 8 + signature.ticketIndex * 2,
            publicKeyUnits: 1
        };
    }
};

function generateShrincs(random: SeededRandom, dial: ToyDial) {
    const bits = dial.hashBits;
    const ticketCount = dial.ticketCount;
    const ticketSecrets: WotsSecret[] = [];
    const ticketPublics: WotsPublic[] = [];
    const leaves: number[] = [];
    for (let index = 0; index < ticketCount; index++) {
        const keys = generateWotsKeys(random, bits);
        ticketSecrets.push(keys.secret);
        ticketPublics.push(keys.publicKey);
        leaves.push(leafHash(bits, keys.publicKey));
    }
    const statefulRoot = caterpillarRoot(bits, leaves);
    const stateless = slhDsaScheme.generateKeys(random, { ...dial, layers: 1 });
    const combinedRoot = toyHash(bits, statefulRoot, stateless.publicKey.root);
    return {
        publicKey: {
            bits,
            combinedRoot,
            statefulRoot,
            statelessPublic: stateless.publicKey
        },
        secret: {
            bits,
            ticketCount,
            ticketSecrets,
            ticketPublics,
            device: {
                nextTicket: 0,
                stateTrusted: true,
                policy: 'careful' as const
            },
            statelessSecret: stateless.secret,
            statefulRoot
        }
    };
}

function signShrincs(secret: ShrincsSecret, message: string, random: SeededRandom) {
    const ticketsExhausted = secret.device.nextTicket >= secret.ticketCount;
    const useFallback = !secret.device.stateTrusted || ticketsExhausted;
    if (useFallback) {
        const result = slhDsaScheme.sign(secret.statelessSecret, message, random);
        return {
            signature: {
                kind: 'fallback' as const,
                statelessSignature: result.signature,
                statefulRoot: secret.statefulRoot
            },
            secret: { ...secret, statelessSecret: result.secret }
        };
    }
    const ticketIndex = secret.device.nextTicket;
    const wotsSignature = signWots(secret.ticketSecrets[ticketIndex]!, message);
    const leaves = secret.ticketPublics.map(publicKey => leafHash(secret.bits, publicKey));
    return {
        signature: {
            kind: 'stateful' as const,
            ticketIndex,
            wotsSignature,
            authPath: caterpillarAuthPath(secret.bits, leaves, ticketIndex)
        },
        secret: {
            ...secret,
            device: { ...secret.device, nextTicket: ticketIndex + 1 }
        }
    };
}

function verifyShrincs(publicKey: ShrincsPublicKey, message: string, signature: ShrincsSignature): boolean {
    if (signature.kind === 'fallback') {
        const ok = slhDsaScheme.verify(publicKey.statelessPublic, message, signature.statelessSignature);
        if (!ok) return false;
        const combined = toyHash(publicKey.bits, signature.statefulRoot, publicKey.statelessPublic.root);
        return combined === publicKey.combinedRoot;
    }
    if (!sameDigits(signature.wotsSignature.digits, messageToDigits(publicKey.bits, message))) {
        return false;
    }
    const leaf = leafHash(publicKey.bits, recoverWotsPublic(signature.wotsSignature));
    const pathOk = verifyCaterpillarPath(
        publicKey.bits,
        leaf,
        signature.ticketIndex,
        signature.authPath,
        publicKey.statefulRoot
    );
    if (!pathOk) return false;
    const combined = toyHash(publicKey.bits, publicKey.statefulRoot, publicKey.statelessPublic.root);
    return combined === publicKey.combinedRoot;
}
