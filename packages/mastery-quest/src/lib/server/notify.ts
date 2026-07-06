export async function notifySessionWorker(
    platform: App.Platform | undefined,
    gameId: string,
    message: unknown
): Promise<void> {
    const sessionUrl = platform?.env?.SESSION_WORKER_URL;
    if (!sessionUrl) return;
    try {
        await fetch(`${sessionUrl}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameId, message })
        });
    } catch {
        // best-effort notification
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
