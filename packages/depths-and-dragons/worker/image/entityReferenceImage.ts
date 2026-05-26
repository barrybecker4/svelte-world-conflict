import type { CharacterSheet, GameRecord, VisualEntity } from '../../src/lib/game/types';
import {
    appearanceForSheet,
    appearanceLabelForSheet,
    pcVisualEntityId
} from '../../src/lib/game/character/characterPortraitAppearance';
import { entityMatchesPrompt } from '../../src/lib/game/visual/visualRegistry';
import type { DndWorkerEnv } from '../env';
import { dndLog, dndWarn } from '../dndLog';
import type { ImageProvider } from './types';
import { entityReferenceSeed } from './sceneImageSeed';
import {
    portraitReferenceBlob,
    pcPortraitSlug,
    presentSheets
} from './sceneImageReferences';

const ENTITY_REF_SIZE = 512;

export function entityReferenceR2Key(gameId: string, entityId: string): string {
    const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || 'entity';
    return `images/${gameId}/refs/${safeId}.jpeg`;
}

export function collectInvalidatedEntityReferenceIds(
    before: Record<string, VisualEntity> | undefined,
    after: Record<string, VisualEntity> | undefined
): string[] {
    if (!before) return [];
    const ids: string[] = [];
    for (const [id, prev] of Object.entries(before)) {
        if (!prev.referenceImageUrl?.trim()) continue;
        const next = after?.[id];
        if (!next?.referenceImageUrl?.trim()) {
            ids.push(id);
        }
    }
    return ids;
}

export async function deleteEntityReferenceImages(
    env: DndWorkerEnv,
    gameId: string,
    entityIds: string[]
): Promise<void> {
    if (!env.SCENE_IMAGES || entityIds.length === 0) return;
    await Promise.all(entityIds.map((id) => env.SCENE_IMAGES!.delete(entityReferenceR2Key(gameId, id))));
}

export interface EntityNeedingReference {
    entityId: string;
    entity: VisualEntity;
    isPc: boolean;
    sheet?: CharacterSheet;
}

export function buildEntityReferencePrompt(entity: VisualEntity, isPc: boolean): string {
    const appearance = entity.appearance?.trim() || entity.label;
    const subject = isPc ? `${entity.label}, ${appearance}` : `${entity.label}: ${appearance}`;
    return [
        'Realistic cinematic fantasy character reference sheet, single subject only, full body, neutral dark backdrop',
        'No other characters, no text, no UI, no weapons in action pose',
        'Locked face, species, hair, body type, and outfit for reuse in later scenes',
        subject
    ].join('. ');
}

function matchedNpcEntities(
    game: GameRecord,
    dmPrompt: string,
    presentPcIds: Set<string>
): VisualEntity[] {
    const registry = game.dnd.visualRegistry;
    if (!registry) return [];
    return Object.values(registry)
        .filter((e) => !presentPcIds.has(e.id) && entityMatchesPrompt(e, dmPrompt))
        .sort((a, b) => (a.lastSeenAt ?? 0) - (b.lastSeenAt ?? 0));
}

export function listEntitiesNeedingReference(
    game: GameRecord,
    dmPrompt: string,
    presentSlots: number[]
): EntityNeedingReference[] {
    const registry = game.dnd.visualRegistry;
    if (!registry) return [];

    const present = presentSheets(game, presentSlots);
    const presentPcIds = new Set(present.map((s) => pcVisualEntityId(s.ownerSlot)));
    const needing: EntityNeedingReference[] = [];

    for (const sheet of present) {
        const entityId = pcVisualEntityId(sheet.ownerSlot);
        const entity = registry[entityId];
        if (!entity || entity.referenceImageUrl?.trim()) continue;
        needing.push({ entityId, entity, isPc: true, sheet });
    }

    for (const entity of matchedNpcEntities(game, dmPrompt, presentPcIds)) {
        if (entity.referenceImageUrl?.trim()) continue;
        needing.push({ entityId: entity.id, entity, isPc: false });
    }

    return needing;
}

async function pcBootstrapReference(
    env: DndWorkerEnv,
    sheet: CharacterSheet
): Promise<{ label: string; blob: Blob } | undefined> {
    const slug = pcPortraitSlug(sheet);
    if (!slug) return undefined;
    try {
        const blob = await portraitReferenceBlob(env, slug);
        return { label: sheet.name, blob };
    } catch {
        return undefined;
    }
}

export async function ensureEntityReferenceImages(
    env: DndWorkerEnv,
    gameId: string,
    game: GameRecord,
    dmPrompt: string,
    presentSlots: number[],
    images: ImageProvider
): Promise<boolean> {
    if (!images.generateEntityReference) return false;

    const needing = listEntitiesNeedingReference(game, dmPrompt, presentSlots);
    if (needing.length === 0) return false;

    const registry = game.dnd.visualRegistry;
    if (!registry) return false;

    let changed = false;
    for (const item of needing) {
        if (registry[item.entityId]?.referenceImageUrl?.trim()) continue;

        const prompt = buildEntityReferencePrompt(item.entity, item.isPc);
        const seed = entityReferenceSeed(gameId, item.entityId);
        const references = item.isPc && item.sheet
            ? await pcBootstrapReference(env, item.sheet)
            : undefined;

        try {
            const url = await images.generateEntityReference(prompt, gameId, item.entityId, {
                seed,
                useConsistentImages: true,
                width: ENTITY_REF_SIZE,
                height: ENTITY_REF_SIZE,
                references: references ? [references] : undefined
            });
            if (!url) continue;

            const entry = registry[item.entityId];
            if (!entry) continue;
            entry.referenceImageUrl = url;
            changed = true;
            dndLog(gameId, 'entity_ref_generated', {
                entityId: item.entityId,
                label: item.entity.label,
                isPc: item.isPc,
                url
            });
        } catch (e) {
            dndWarn(gameId, 'entity_ref_failed', {
                entityId: item.entityId,
                label: item.entity.label,
                error: e instanceof Error ? e.message : String(e)
            });
        }
    }

    return changed;
}

export function entityReferenceDescription(
    entity: VisualEntity,
    sheet?: CharacterSheet
): string {
    if (sheet) {
        return appearanceLabelForSheet(sheet.race, sheet.class, sheet.gender);
    }
    return entity.appearance?.trim() || entity.label;
}

export function pcAppearanceFromSheet(sheet: CharacterSheet): string {
    return appearanceForSheet(sheet.race, sheet.class, sheet.gender);
}
