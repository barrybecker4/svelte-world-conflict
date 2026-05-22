import type { CharacterSheet, GameRecord, VisualEntity } from '../../src/lib/game/types';
import { characterPortraitSlug } from '../../src/lib/game/character/characterPortraits';
import {
    appearanceLabelForSheet,
    pcVisualEntityId
} from '../../src/lib/game/character/characterPortraitAppearance';
import { entityMatchesPrompt } from '../../src/lib/game/visual/visualRegistry';
import type { DndWorkerEnv } from '../env';
import { dndWarn } from '../dndLog';

const MAX_REFERENCE_IMAGES = 4;
const REFERENCE_MAX_EDGE = 512;
/** Matches normalize-character-portraits.ts full.webp output; both edges stay under Flux 512 limit. */
const PORTRAIT_FULL_W = 260;
const PORTRAIT_FULL_H = 500;

export type SceneReferenceSource = 'portrait' | 'scene';

export interface SceneImageReference {
    entityId: string;
    label: string;
    /** Short textual description (e.g. "Male Dragonborn Fighter") to reinforce the reference image. */
    description: string;
    blob: Blob;
    source: SceneReferenceSource;
}

export function resolvePcPortraitUrl(
    env: DndWorkerEnv,
    sheet: CharacterSheet
): string | undefined {
    const base = env.PAGES_APP_URL?.trim().replace(/\/$/, '');
    if (!base) return undefined;
    const slug = characterPortraitSlug(sheet.race, sheet.class, sheet.gender);
    if (!slug) return undefined;
    return `${base}/characters/${slug}/full.webp`;
}

async function fetchImageBytes(url: string): Promise<ArrayBuffer> {
    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`Failed to fetch reference image (${res.status}): ${url}`);
    }
    return res.arrayBuffer();
}

async function fetchPortraitBytesFromAssets(
    env: DndWorkerEnv,
    slug: string
): Promise<ArrayBuffer | null> {
    if (!env.CHARACTER_PORTRAITS) return null;
    const res = await env.CHARACTER_PORTRAITS.fetch(
        new Request(`https://character-portraits/${slug}/full.webp`)
    );
    if (!res.ok) return null;
    return res.arrayBuffer();
}

async function fetchPortraitBytes(env: DndWorkerEnv, slug: string): Promise<ArrayBuffer> {
    const fromAssets = await fetchPortraitBytesFromAssets(env, slug);
    if (fromAssets) return fromAssets;

    const base = env.PAGES_APP_URL?.trim().replace(/\/$/, '');
    if (!base) {
        throw new Error('No portrait source: CHARACTER_PORTRAITS assets missing and PAGES_APP_URL unset');
    }
    return fetchImageBytes(`${base}/characters/${slug}/full.webp`);
}

function canResizeInWorker(): boolean {
    return (
        typeof createImageBitmap === 'function' &&
        typeof OffscreenCanvas !== 'undefined'
    );
}

async function resizeToMaxEdge(bytes: ArrayBuffer, maxEdge: number): Promise<Blob> {
    const blob = new Blob([bytes]);
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        bitmap.close();
        throw new Error('OffscreenCanvas 2d context unavailable');
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return canvas.convertToBlob({ type: 'image/png' });
}

async function portraitReferenceBlob(env: DndWorkerEnv, slug: string): Promise<Blob> {
    const bytes = await fetchPortraitBytes(env, slug);
    if (PORTRAIT_FULL_W <= REFERENCE_MAX_EDGE && PORTRAIT_FULL_H <= REFERENCE_MAX_EDGE) {
        return new Blob([bytes], { type: 'image/webp' });
    }
    if (!canResizeInWorker()) {
        throw new Error('Portrait resize requires createImageBitmap (unavailable in this worker)');
    }
    return resizeToMaxEdge(bytes, REFERENCE_MAX_EDGE);
}

export async function fetchSceneReferenceBlob(url: string): Promise<Blob> {
    const bytes = await fetchImageBytes(url);
    if (canResizeInWorker()) {
        return resizeToMaxEdge(bytes, REFERENCE_MAX_EDGE);
    }
    return new Blob([bytes], { type: 'image/jpeg' });
}

function presentSheets(game: GameRecord, presentSlots: number[]): CharacterSheet[] {
    const sheets: CharacterSheet[] = [];
    for (const slot of presentSlots) {
        const sheet = game.dnd.sheets[String(slot)];
        if (sheet) sheets.push(sheet);
    }
    return sheets;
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
        .sort((a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0));
}

function pcPortraitSlug(sheet: CharacterSheet): string | undefined {
    return characterPortraitSlug(sheet.race, sheet.class, sheet.gender);
}

function pcSceneReferenceUrl(game: GameRecord, sheet: CharacterSheet): string | undefined {
    const registryId = pcVisualEntityId(sheet.ownerSlot);
    return game.dnd.visualRegistry?.[registryId]?.referenceImageUrl?.trim();
}

async function tryAddReferenceFromUrl(
    gameId: string,
    refs: SceneImageReference[],
    candidate: Omit<SceneImageReference, 'blob'> & { url: string }
): Promise<boolean> {
    try {
        const blob = await fetchSceneReferenceBlob(candidate.url);
        refs.push({
            entityId: candidate.entityId,
            label: candidate.label,
            description: candidate.description,
            blob,
            source: candidate.source
        });
        return true;
    } catch (e) {
        dndWarn(gameId, 'scene_ref_fetch_failed', {
            entityId: candidate.entityId,
            label: candidate.label,
            url: candidate.url,
            error: e instanceof Error ? e.message : String(e)
        });
        return false;
    }
}

async function tryAddPcReference(
    gameId: string,
    env: DndWorkerEnv,
    game: GameRecord,
    refs: SceneImageReference[],
    sheet: CharacterSheet
): Promise<boolean> {
    const slug = pcPortraitSlug(sheet);
    const entityId = pcVisualEntityId(sheet.ownerSlot);
    const description = appearanceLabelForSheet(sheet.race, sheet.class, sheet.gender);
    if (!slug) {
        dndWarn(gameId, 'scene_ref_no_pc_slug', {
            slot: sheet.ownerSlot,
            name: sheet.name,
            race: sheet.race,
            class: sheet.class
        });
        return false;
    }

    try {
        const blob = await portraitReferenceBlob(env, slug);
        refs.push({
            entityId,
            label: sheet.name,
            description,
            blob,
            source: 'portrait'
        });
        return true;
    } catch (e) {
        dndWarn(gameId, 'scene_ref_portrait_failed', {
            entityId,
            label: sheet.name,
            slug,
            error: e instanceof Error ? e.message : String(e)
        });
    }

    const sceneUrl = pcSceneReferenceUrl(game, sheet);
    if (!sceneUrl) return false;
    return tryAddReferenceFromUrl(gameId, refs, {
        entityId,
        label: sheet.name,
        description,
        source: 'scene',
        url: sceneUrl
    });
}

export async function collectSceneReferences(
    env: DndWorkerEnv,
    gameId: string,
    game: GameRecord,
    dmPrompt: string,
    presentSlots: number[]
): Promise<SceneImageReference[]> {
    const refs: SceneImageReference[] = [];
    const present = presentSheets(game, presentSlots);
    const presentPcIds = new Set(present.map((s) => pcVisualEntityId(s.ownerSlot)));

    for (const sheet of present) {
        if (refs.length >= MAX_REFERENCE_IMAGES) break;
        await tryAddPcReference(gameId, env, game, refs, sheet);
    }

    const npcs = matchedNpcEntities(game, dmPrompt, presentPcIds);
    for (const entity of npcs) {
        if (refs.length >= MAX_REFERENCE_IMAGES) break;
        const url = entity.referenceImageUrl?.trim();
        if (!url) continue;
        await tryAddReferenceFromUrl(gameId, refs, {
            entityId: entity.id,
            label: entity.label,
            description: entity.appearance?.trim() || entity.label,
            source: 'scene',
            url
        });
    }

    return refs;
}

export function assignSceneReferenceUrlsAfterScene(
    game: GameRecord,
    dmPrompt: string,
    presentSlots: number[],
    sceneUrl: string
): boolean {
    const registry = game.dnd.visualRegistry;
    if (!registry) return false;

    const present = presentSheets(game, presentSlots);
    const presentPcIds = new Set(present.map((s) => pcVisualEntityId(s.ownerSlot)));
    const npcs = matchedNpcEntities(game, dmPrompt, presentPcIds);

    let changed = false;
    for (const sheet of present) {
        const id = pcVisualEntityId(sheet.ownerSlot);
        const entry = registry[id];
        if (!entry || entry.referenceImageUrl) continue;
        entry.referenceImageUrl = sceneUrl;
        changed = true;
    }
    for (const entity of npcs) {
        const entry = registry[entity.id];
        if (!entry || entry.referenceImageUrl) continue;
        entry.referenceImageUrl = sceneUrl;
        changed = true;
    }
    return changed;
}
