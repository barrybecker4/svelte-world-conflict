/**
 * Guards async load/refetch handlers against out-of-order responses when
 * multiple overlapping requests are in flight (e.g. poll + manual refresh).
 */
export function useLoadSeqGuard() {
    let loadSeq = 0;

    function beginLoad(): number {
        return ++loadSeq;
    }

    function isCurrentLoad(seq: number): boolean {
        return seq === loadSeq;
    }

    return { beginLoad, isCurrentLoad };
}
