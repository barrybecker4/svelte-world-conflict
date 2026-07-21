/** True when another player holds a correct digit that must not be cleared or overwritten. */
export function isCorrectLockedCell(
    value: number,
    current: number,
    creditedSlot: number,
    actorSlot: number,
    solutionValue: number | undefined
): boolean {
    return (
        value !== current &&
        creditedSlot >= 0 &&
        creditedSlot !== actorSlot &&
        solutionValue !== undefined &&
        current === solutionValue
    );
}
