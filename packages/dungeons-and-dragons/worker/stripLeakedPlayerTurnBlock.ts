/**
 * Some models echo the PLAYER TURN(S) block from the user prompt into narration.
 */
export function stripLeakedPlayerTurnBlock(narrative: string): string {
    const marker = narrative.indexOf('PLAYER TURN(S):');
    if (marker >= 0) {
        return narrative.slice(0, marker).trimEnd();
    }

    const turnLine = /^\[[^\]]+\/\s*action\]\s*What do you do next\?\s*$/gm;
    let cleaned = narrative.replace(turnLine, '').trimEnd();
    while (cleaned.endsWith('\n\n\n')) {
        cleaned = cleaned.slice(0, -1);
    }
    return cleaned;
}
