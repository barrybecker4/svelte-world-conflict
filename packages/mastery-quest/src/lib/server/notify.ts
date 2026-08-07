/**
 * POST to the session worker `/notify`. Must be awaited (or passed to
 * `platform.context.waitUntil`) — a fire-and-forget `void notify…` is often
 * cancelled when the Pages request finishes, so classroom openings never run.
 */
export async function notifySessionWorker(
    platform: App.Platform | undefined,
    gameId: string,
    message: unknown
): Promise<void> {
    const sessionUrl = platform?.env?.SESSION_WORKER_URL;
    if (!sessionUrl) {
        console.warn('[mq] SESSION_WORKER_URL unset — skip session notify', { gameId });
        return;
    }
    try {
        const res = await fetch(`${sessionUrl}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameId, message })
        });
        if (!res.ok) {
            console.warn('[mq] session notify failed', { gameId, status: res.status });
        }
    } catch (e) {
        console.warn('[mq] session notify error', {
            gameId,
            error: e instanceof Error ? e.message : String(e)
        });
    }
}

export async function generateSubSkillsFromWorker(
    platform: App.Platform | undefined,
    topic: string
): Promise<Array<{ id: string; name: string; description: string; order: number }> | null> {
    const sessionUrl = platform?.env?.SESSION_WORKER_URL;
    if (!sessionUrl) return null;
    const res = await fetch(`${sessionUrl}/generate-sub-skills`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic })
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
        subSkills?: Array<{ id: string; name: string; description: string; order: number }>;
    };
    return data.subSkills ?? null;
}
