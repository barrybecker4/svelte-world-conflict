import { authPath, merkleRoot, verifyAuthPath } from '../merkle';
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
import type { SignaturePart, ToyDial, ToySignatureScheme, ToySizes } from '../types';
import { DEFAULT_TOY_DIAL } from '../types';

export interface SlhDsaPublicKey {
    bits: number;
    layers: 1 | 2;
    root: number;
    treeHeight: number;
    leafCount: number;
}

export interface SlhDsaSecret {
    bits: number;
    layers: 1 | 2;
    seed: number;
    treeHeight: number;
    leafSecrets: WotsSecret[];
    leafPublics: WotsPublic[];
    bottomRoots?: number[];
    topLeafSecrets?: WotsSecret[];
    topLeafPublics?: WotsPublic[];
}

export interface SlhDsaSignature {
    leafIndex: number;
    wotsSignature: WotsSignature;
    authPath: number[];
    bottomRoot?: number;
    topLeafIndex?: number;
    topWotsSignature?: WotsSignature;
    topAuthPath?: number[];
}

function leafHash(bits: number, publicKey: WotsPublic): number {
    return toyHash(bits, 'leaf-pk', ...publicKey.chainEnds);
}

function buildLeaves(random: SeededRandom, bits: number, count: number) {
    const secrets: WotsSecret[] = [];
    const publics: WotsPublic[] = [];
    const leaves: number[] = [];
    for (let index = 0; index < count; index++) {
        const keys = generateWotsKeys(random, bits);
        secrets.push(keys.secret);
        publics.push(keys.publicKey);
        leaves.push(leafHash(bits, keys.publicKey));
    }
    return { secrets, publics, leaves };
}

function pickLeafIndex(seed: number, message: string, random: SeededRandom, capacity: number): number {
    const indexBits = Math.max(1, Math.ceil(Math.log2(capacity)));
    const randomizer = random.nextInt(1 << 20);
    return toyHash(indexBits, seed, message, randomizer) % capacity;
}

function sameDigits(left: number[], right: number[]): boolean {
    if (left.length !== right.length) return false;
    return left.every((value, index) => value === right[index]);
}

export const slhDsaScheme: ToySignatureScheme<SlhDsaPublicKey, SlhDsaSecret, SlhDsaSignature> = {
    id: 'slh-dsa',
    simplifiedNotes: [
        'Toy hypertree over WOTS; FORS omitted.',
        'Real SLH-DSA picks from roughly 2^64 leaves so collisions practically never happen.'
    ],
    generateKeys(random, dial: ToyDial = DEFAULT_TOY_DIAL) {
        if (dial.layers === 2) return generateTwoLayer(random, dial);
        return generateOneLayer(random, dial);
    },
    sign(secret, message, random) {
        if (secret.layers === 2) return signTwoLayer(secret, message, random);
        return signOneLayer(secret, message, random);
    },
    verify(publicKey, message, signature) {
        if (publicKey.layers === 2) return verifyTwoLayer(publicKey, message, signature);
        return verifyOneLayer(publicKey, message, signature);
    },
    describeSignature(signature): SignaturePart[] {
        const parts: SignaturePart[] = [
            { label: 'leafIndex', value: String(signature.leafIndex) },
            { label: 'authPathLength', value: String(signature.authPath.length) }
        ];
        if (signature.topLeafIndex !== undefined) {
            parts.push({ label: 'topLeafIndex', value: String(signature.topLeafIndex) });
        }
        return parts;
    },
    measureSizes(signature): ToySizes {
        const pathUnits = signature.authPath.length + (signature.topAuthPath?.length ?? 0);
        return {
            signatureUnits: signature.wotsSignature.revealed.length + pathUnits,
            publicKeyUnits: 1
        };
    }
};

function generateOneLayer(random: SeededRandom, dial: ToyDial) {
    const bits = dial.hashBits;
    const count = 1 << dial.treeHeight;
    const material = buildLeaves(random, bits, count);
    return {
        publicKey: {
            bits,
            layers: 1 as const,
            root: merkleRoot(bits, material.leaves),
            treeHeight: dial.treeHeight,
            leafCount: count
        },
        secret: {
            bits,
            layers: 1 as const,
            seed: random.nextInt(1 << 30),
            treeHeight: dial.treeHeight,
            leafSecrets: material.secrets,
            leafPublics: material.publics
        }
    };
}

function generateTwoLayer(random: SeededRandom, dial: ToyDial) {
    const bits = dial.hashBits;
    const perTree = 1 << dial.treeHeight;
    const leafSecrets: WotsSecret[] = [];
    const leafPublics: WotsPublic[] = [];
    const bottomRoots: number[] = [];
    for (let tree = 0; tree < perTree; tree++) {
        const material = buildLeaves(random, bits, perTree);
        leafSecrets.push(...material.secrets);
        leafPublics.push(...material.publics);
        bottomRoots.push(merkleRoot(bits, material.leaves));
    }
    const top = buildLeaves(random, bits, perTree);
    const topLeaves = bottomRoots.map((root, index) =>
        toyHash(bits, 'top-leaf', root, leafHash(bits, top.publics[index]!))
    );
    return {
        publicKey: {
            bits,
            layers: 2 as const,
            root: merkleRoot(bits, topLeaves),
            treeHeight: dial.treeHeight,
            leafCount: perTree * perTree
        },
        secret: {
            bits,
            layers: 2 as const,
            seed: random.nextInt(1 << 30),
            treeHeight: dial.treeHeight,
            leafSecrets,
            leafPublics,
            bottomRoots,
            topLeafSecrets: top.secrets,
            topLeafPublics: top.publics
        }
    };
}

function signOneLayer(secret: SlhDsaSecret, message: string, random: SeededRandom) {
    const leafIndex = pickLeafIndex(secret.seed, message, random, secret.leafSecrets.length);
    const wotsSignature = signWots(secret.leafSecrets[leafIndex]!, message);
    const leaves = secret.leafPublics.map(publicKey => leafHash(secret.bits, publicKey));
    return {
        signature: {
            leafIndex,
            wotsSignature,
            authPath: authPath(secret.bits, leaves, leafIndex)
        },
        secret
    };
}

function signTwoLayer(secret: SlhDsaSecret, message: string, random: SeededRandom) {
    const perTree = 1 << secret.treeHeight;
    const leafIndex = pickLeafIndex(secret.seed, message, random, secret.leafSecrets.length);
    const treeIndex = Math.floor(leafIndex / perTree);
    const localIndex = leafIndex % perTree;
    const wotsSignature = signWots(secret.leafSecrets[leafIndex]!, message);
    const bottomSlice = secret.leafPublics.slice(treeIndex * perTree, (treeIndex + 1) * perTree);
    const bottomLeaves = bottomSlice.map(publicKey => leafHash(secret.bits, publicKey));
    const bottomRoot = secret.bottomRoots![treeIndex]!;
    const topWotsSignature = signWots(secret.topLeafSecrets![treeIndex]!, `root:${bottomRoot}`);
    const topLeaves = secret.bottomRoots!.map((root, index) =>
        toyHash(secret.bits, 'top-leaf', root, leafHash(secret.bits, secret.topLeafPublics![index]!))
    );
    return {
        signature: {
            leafIndex,
            wotsSignature,
            authPath: authPath(secret.bits, bottomLeaves, localIndex),
            bottomRoot,
            topLeafIndex: treeIndex,
            topWotsSignature,
            topAuthPath: authPath(secret.bits, topLeaves, treeIndex)
        },
        secret
    };
}

function verifyOneLayer(publicKey: SlhDsaPublicKey, message: string, signature: SlhDsaSignature): boolean {
    if (signature.authPath.length !== publicKey.treeHeight) return false;
    if (!sameDigits(signature.wotsSignature.digits, messageToDigits(publicKey.bits, message))) {
        return false;
    }
    const leaf = leafHash(publicKey.bits, recoverWotsPublic(signature.wotsSignature));
    return verifyAuthPath(publicKey.bits, leaf, signature.leafIndex, signature.authPath, publicKey.root);
}

function verifyTwoLayer(publicKey: SlhDsaPublicKey, message: string, signature: SlhDsaSignature): boolean {
    if (signature.bottomRoot === undefined) return false;
    if (signature.topLeafIndex === undefined) return false;
    if (!signature.topWotsSignature || !signature.topAuthPath) return false;
    if (signature.authPath.length !== publicKey.treeHeight) return false;
    if (signature.topAuthPath.length !== publicKey.treeHeight) return false;
    if (!sameDigits(signature.wotsSignature.digits, messageToDigits(publicKey.bits, message))) {
        return false;
    }
    const perTree = 1 << publicKey.treeHeight;
    const localIndex = signature.leafIndex % perTree;
    const bottomLeaf = leafHash(publicKey.bits, recoverWotsPublic(signature.wotsSignature));
    const bottomOk = verifyAuthPath(publicKey.bits, bottomLeaf, localIndex, signature.authPath, signature.bottomRoot);
    if (!bottomOk) return false;
    const topMessage = `root:${signature.bottomRoot}`;
    if (!sameDigits(signature.topWotsSignature.digits, messageToDigits(publicKey.bits, topMessage))) {
        return false;
    }
    const topPublic = recoverWotsPublic(signature.topWotsSignature);
    const topLeaf = toyHash(publicKey.bits, 'top-leaf', signature.bottomRoot, leafHash(publicKey.bits, topPublic));
    return verifyAuthPath(publicKey.bits, topLeaf, signature.topLeafIndex, signature.topAuthPath, publicKey.root);
}
