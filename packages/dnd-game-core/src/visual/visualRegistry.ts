import type { VisualEntity } from '../types';

export function normalizeVisualEntityId(label: string): string {
    return (
        label
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64) || 'entity'
    );
}

export function formatVisualRegistryForPrompt(registry: Record<string, VisualEntity> | undefined): string {
    if (!registry || Object.keys(registry).length === 0) {
        return '(none yet)';
    }
    return Object.values(registry)
        .map(e => `- ${e.id} (${e.label}): ${e.appearance}`)
        .join('\n');
}

export function mergeVisualEntities(
    registry: Record<string, VisualEntity> | undefined,
    incoming: Array<{ id: string; label: string; appearance: string }>,
    now: number
): Record<string, VisualEntity> {
    const next = { ...(registry ?? {}) };
    for (const entry of incoming) {
        const id = entry.id.trim() || normalizeVisualEntityId(entry.label);
        const existing = next[id];
        if (!existing) {
            next[id] = {
                id,
                label: entry.label.trim() || id,
                appearance: entry.appearance.trim(),
                lastSeenAt: now
            };
            continue;
        }
        const incomingAppearance = entry.appearance.trim();
        const appearanceChanged = incomingAppearance.length > 0 && incomingAppearance !== existing.appearance;
        next[id] = {
            ...existing,
            label: entry.label.trim() || existing.label,
            appearance: appearanceChanged ? incomingAppearance : existing.appearance,
            lastSeenAt: now,
            ...(appearanceChanged ? { referenceImageUrl: undefined } : {})
        };
    }
    return next;
}

export function entityMatchesPrompt(entity: VisualEntity, dmPrompt: string): boolean {
    const hay = dmPrompt.toLowerCase();
    if (hay.includes(entity.id.toLowerCase())) return true;
    const label = entity.label.trim();
    if (label.length >= 3 && hay.includes(label.toLowerCase())) return true;
    const words = label
        .toLowerCase()
        .split(/\s+/)
        .filter(w => w.length >= 4);
    return words.some(w => hay.includes(w));
}
