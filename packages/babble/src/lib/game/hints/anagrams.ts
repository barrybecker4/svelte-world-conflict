import type { TrieNode } from '../dictionary';
import type { Tile } from '../types';

export function groupRackIds(rack: Tile[]): Map<string, string[]> {
    const m = new Map<string, string[]>();
    for (const t of rack) {
        const k = t.letter;
        if (!m.has(k)) m.set(k, []);
        m.get(k)!.push(t.id);
    }
    return m;
}

/** Words formable from rack letters (+ blanks) via the dictionary trie. */
export function collectAnagrams(
    node: TrieNode,
    letters: string[],
    blanks: number,
    prefix: string,
    out: Set<string>
): void {
    if (node.isWord && prefix.length >= 2) out.add(prefix);
    if (prefix.length >= 7 + blanks) return;

    const used = new Set<string>();
    for (let i = 0; i < letters.length; i++) {
        const ch = letters[i];
        if (used.has(ch)) continue;
        used.add(ch);
        const child = node.children.get(ch);
        if (!child) continue;
        const nextLetters = letters.slice(0, i).concat(letters.slice(i + 1));
        collectAnagrams(child, nextLetters, blanks, prefix + ch, out);
    }
    if (blanks > 0) {
        for (const [ch, child] of node.children) {
            collectAnagrams(child, letters, blanks - 1, prefix + ch, out);
        }
    }
}
