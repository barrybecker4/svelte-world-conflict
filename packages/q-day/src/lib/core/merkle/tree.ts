import { toyHash } from '../hash/toyHash';

export function hashNode(bits: number, left: number, right: number): number {
    return toyHash(bits, 'merkle', left, right);
}

export function buildMerkleLayers(bits: number, leaves: number[]): number[][] {
    const layers: number[][] = [leaves.slice()];
    let current = leaves;
    while (current.length > 1) {
        const next: number[] = [];
        for (let index = 0; index < current.length; index += 2) {
            const left = current[index]!;
            const right = current[index + 1] ?? left;
            next.push(hashNode(bits, left, right));
        }
        layers.push(next);
        current = next;
    }
    return layers;
}

export function merkleRoot(bits: number, leaves: number[]): number {
    const layers = buildMerkleLayers(bits, leaves);
    return layers[layers.length - 1]![0]!;
}

export function authPath(bits: number, leaves: number[], leafIndex: number): number[] {
    const layers = buildMerkleLayers(bits, leaves);
    const path: number[] = [];
    let index = leafIndex;
    for (let level = 0; level < layers.length - 1; level++) {
        const layer = layers[level]!;
        const siblingIndex = index ^ 1;
        const sibling = layer[siblingIndex] ?? layer[index]!;
        path.push(sibling);
        index = Math.floor(index / 2);
    }
    return path;
}

export function verifyAuthPath(bits: number, leaf: number, leafIndex: number, path: number[], root: number): boolean {
    let current = leaf;
    let index = leafIndex;
    for (const sibling of path) {
        const leftIsCurrent = (index & 1) === 0;
        current = leftIsCurrent ? hashNode(bits, current, sibling) : hashNode(bits, sibling, current);
        index = Math.floor(index / 2);
    }
    return current === root;
}
