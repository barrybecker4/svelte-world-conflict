export function resolveDisplayedSceneUrl(input: {
    threadSceneUrl?: string | null;
    pendingSceneUrl?: string | null;
    scenarioInitialSceneUrl?: string | null;
}): string | null {
    const threadSceneUrl = normalizeSceneUrl(input.threadSceneUrl);
    const pendingSceneUrl = normalizeSceneUrl(input.pendingSceneUrl);
    const scenarioInitialSceneUrl = normalizeSceneUrl(input.scenarioInitialSceneUrl);
    return threadSceneUrl ?? pendingSceneUrl ?? scenarioInitialSceneUrl ?? null;
}

function normalizeSceneUrl(url: string | null | undefined): string | null {
    if (url == null || url.trim() === '') return null;
    return url;
}
