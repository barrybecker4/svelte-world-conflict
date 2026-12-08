/** TOY hash — not cryptographic. Cyrb53-style mix truncated to `bits`. */
export function toyHash(bits: number, ...parts: Array<string | number | boolean>): number {
    const material = parts.map(String).join('\0');
    const mixed = mixCyrb53(material);
    const mask = bits >= 31 ? 0x7fffffff : (1 << bits) - 1;
    return mixed & mask;
}

function mixCyrb53(text: string, seed = 0): number {
    let hashOne = 0xdeadbeef ^ seed;
    let hashTwo = 0x41c6ce57 ^ seed;
    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index);
        hashOne = Math.imul(hashOne ^ code, 2654435761);
        hashTwo = Math.imul(hashTwo ^ code, 1597334677);
    }
    hashOne = Math.imul(hashOne ^ (hashOne >>> 16), 2246822507);
    hashOne ^= Math.imul(hashTwo ^ (hashTwo >>> 13), 3266489909);
    hashTwo = Math.imul(hashTwo ^ (hashTwo >>> 16), 2246822507);
    hashTwo ^= Math.imul(hashOne ^ (hashOne >>> 13), 3266489909);
    return 4294967296 * (2097151 & hashTwo) + (hashOne >>> 0);
}
