import { toyHash } from '../hash/toyHash';

/**
 * Unbalanced "caterpillar" over 4 leaves:
 * leaf0 depth 1, leaf1 depth 2, leaf2 and leaf3 share deepest parent.
 * Auth path grows with ticket index (early signatures smaller).
 */
export function buildCaterpillarLeaves(bits: number, leaves: number[]): number {
    return caterpillarRoot(bits, leaves);
}

export function caterpillarRoot(bits: number, leaves: number[]): number {
    if (leaves.length !== 4) {
        return hashFold(bits, leaves);
    }
    const deep = node(bits, leaves[2]!, leaves[3]!, 'deep');
    const mid = node(bits, leaves[1]!, deep, 'mid');
    return node(bits, leaves[0]!, mid, 'root');
}

export function caterpillarAuthPath(bits: number, leaves: number[], ticketIndex: number): number[] {
    if (leaves.length !== 4) return [];
    const deep = node(bits, leaves[2]!, leaves[3]!, 'deep');
    const mid = node(bits, leaves[1]!, deep, 'mid');
    if (ticketIndex === 0) return [mid];
    if (ticketIndex === 1) return [deep, leaves[0]!];
    if (ticketIndex === 2) return [leaves[3]!, leaves[1]!, leaves[0]!];
    return [leaves[2]!, leaves[1]!, leaves[0]!];
}

export function verifyCaterpillarPath(
    bits: number,
    leaf: number,
    ticketIndex: number,
    path: number[],
    root: number
): boolean {
    if (ticketIndex === 0) {
        if (path.length !== 1) return false;
        return node(bits, leaf, path[0]!, 'root') === root;
    }
    if (ticketIndex === 1) {
        if (path.length !== 2) return false;
        const mid = node(bits, leaf, path[0]!, 'mid');
        return node(bits, path[1]!, mid, 'root') === root;
    }
    if (ticketIndex === 2) {
        if (path.length !== 3) return false;
        const deep = node(bits, leaf, path[0]!, 'deep');
        const mid = node(bits, path[1]!, deep, 'mid');
        return node(bits, path[2]!, mid, 'root') === root;
    }
    if (ticketIndex === 3) {
        if (path.length !== 3) return false;
        const deep = node(bits, path[0]!, leaf, 'deep');
        const mid = node(bits, path[1]!, deep, 'mid');
        return node(bits, path[2]!, mid, 'root') === root;
    }
    return false;
}

function node(bits: number, left: number, right: number, tag: string): number {
    return toyHash(bits, 'cat', tag, left, right);
}

function hashFold(bits: number, leaves: number[]): number {
    let current = leaves[0] ?? 0;
    for (let index = 1; index < leaves.length; index++) {
        current = node(bits, current, leaves[index]!, 'fold');
    }
    return current;
}
