const SCENE_PROMPT_DESCRIPTOR_LINE =
    /^(?:pc-\d+|[a-z0-9][a-z0-9-]{1,40})\s*\([^)\n]{1,120}\):\s+.{12,}$/i;

const SCENE_PROMPT_LEAK_MARKER =
    /\b(?:locked appearance|fixed face|fixed skin tone|full-body outfit|never change clothing|silhouette|iconic\s+\w+\s+gear|preserve\s+their\s+exact)\b/i;

function splitLines(text: string): string[] {
    return text.replace(/\r\n/g, '\n').split('\n');
}

/** Remove leaked scene-image descriptor blocks accidentally emitted in DM prose. */
export function stripLeakedScenePromptForDisplay(text: string): string {
    if (!text.trim()) return text;
    const lines = splitLines(text);
    let idx = 0;
    while (idx < lines.length && lines[idx]!.trim() === '') idx++;
    if (idx >= lines.length) return text;

    const start = idx;
    let descriptorCount = 0;
    let markerHit = false;
    while (idx < lines.length) {
        const line = lines[idx]!;
        const trimmed = line.trim();
        if (!trimmed) break;
        if (!SCENE_PROMPT_DESCRIPTOR_LINE.test(trimmed)) {
            break;
        }
        descriptorCount++;
        if (SCENE_PROMPT_LEAK_MARKER.test(trimmed)) markerHit = true;
        idx++;
    }

    if (descriptorCount >= 2 && markerHit) {
        const out = [...lines.slice(0, start), ...lines.slice(idx)];
        return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }

    return text;
}
