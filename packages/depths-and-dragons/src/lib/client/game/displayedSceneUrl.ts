export function resolveDisplayedSceneUrl(input: {
    threadSceneUrl?: string | null;
    pendingSceneUrl?: string | null;
    scenarioInitialSceneUrl?: string | null;
    /** Last generated scene for this thread; keeps prior room art during navigation. */
    lastSceneUrl?: string | null;
}): string | null {
    const scenarioInitialSceneUrl = normalizeSceneUrl(input.scenarioInitialSceneUrl);
    const lastSceneUrl = normalizeSceneUrl(input.lastSceneUrl);
    const threadSceneUrl = preferNonCoverUrl(
        input.threadSceneUrl,
        scenarioInitialSceneUrl,
        lastSceneUrl
    );
    const pendingSceneUrl = preferNonCoverUrl(
        input.pendingSceneUrl,
        scenarioInitialSceneUrl,
        lastSceneUrl
    );
    return threadSceneUrl ?? pendingSceneUrl ?? lastSceneUrl ?? scenarioInitialSceneUrl ?? null;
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
