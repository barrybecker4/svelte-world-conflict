export function resolveDisplayedSceneUrl(input: {
    threadSceneUrl?: string | null;
    pendingSceneUrl?: string | null;
    scenarioInitialSceneUrl?: string | null;
    /** Last generated scene for this thread; keeps prior room art during navigation. */
    lastSceneUrl?: string | null;
}): string | null {
    const scenarioInitialSceneUrl = normalizeSceneUrl(input.scenarioInitialSceneUrl);
    const lastSceneUrl = normalizeSceneUrl(input.lastSceneUrl);
    const threadSceneUrl = preferNonCoverUrl(input.threadSceneUrl, scenarioInitialSceneUrl, lastSceneUrl);
    const pendingSceneUrl = preferNonCoverUrl(input.pendingSceneUrl, scenarioInitialSceneUrl, lastSceneUrl);
    const freshestGenerated = pickFresherSceneUrl(threadSceneUrl, pendingSceneUrl);
    return freshestGenerated ?? lastSceneUrl ?? scenarioInitialSceneUrl ?? null;
}

/**
 * Prefer the newer generated scene URL. R2 scene URLs embed Date.now() as the file id
 * (`…/scene-images/{gameId}/{timestamp}.jpeg`), so a larger id is a later image.
 * When recency is tied or unknown, prefer `a` (caller should pass the preferred fallback first).
 */
export function pickFresherSceneUrl(a: string | null | undefined, b: string | null | undefined): string | null {
    const left = normalizeSceneUrl(a);
    const right = normalizeSceneUrl(b);
    if (!left) return right;
    if (!right) return left;
    if (left === right) return left;
    return sceneImageUrlRecency(right) > sceneImageUrlRecency(left) ? right : left;
}

/** True when `candidate` should replace `current` as the displayed/cached scene for a thread. */
export function shouldReplaceSceneUrl(
    current: string | null | undefined,
    candidate: string | null | undefined,
    scenarioCoverUrl?: string | null
): boolean {
    const next = normalizeSceneUrl(candidate);
    if (!next) return false;
    const prev = normalizeSceneUrl(current);
    if (!prev) return true;
    if (prev === next) return false;
    const cover = normalizeSceneUrl(scenarioCoverUrl);
    if (cover && next === cover) return false;
    if (cover && prev === cover) return true;
    return sceneImageUrlRecency(next) > sceneImageUrlRecency(prev);
}

export function sceneImageUrlRecency(url: string): number {
    const match = /\/(\d+)\.jpe?g(?:\?|#|$)/i.exec(url);
    if (!match) return 0;
    const n = Number(match[1]);
    return Number.isFinite(n) ? n : 0;
}

function preferNonCoverUrl(
    url: string | null | undefined,
    scenarioCoverUrl: string | null,
    lastSceneUrl: string | null
): string | null {
    const normalized = normalizeSceneUrl(url);
    if (!normalized) return null;
    if (scenarioCoverUrl && lastSceneUrl && normalized === scenarioCoverUrl) return null;
    return normalized;
}

function normalizeSceneUrl(url: string | null | undefined): string | null {
    if (url == null || url.trim() === '') return null;
    return url;
}

export function isScenarioCoverSceneUrl(
    url: string | null | undefined,
    scenarioCoverUrl: string | null | undefined
): boolean {
    const normalized = normalizeSceneUrl(url);
    const cover = normalizeSceneUrl(scenarioCoverUrl);
    return normalized != null && cover != null && normalized === cover;
}
