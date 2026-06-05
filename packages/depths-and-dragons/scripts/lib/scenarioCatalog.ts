import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface ScenarioCatalogEntry {
    id: string;
    mapGeneration?: { preserveVariants?: string[] };
}

export interface ScenarioCatalog {
    defaultScenarioId: string;
    scenarios: ScenarioCatalogEntry[];
}

export function gameCoreDataRoot(fromScriptsDir: string): string {
    return join(fromScriptsDir, '../../dnd-game-core/data');
}

export function loadScenarioCatalog(dataRoot: string): ScenarioCatalog {
    const path = join(dataRoot, 'scenarios/catalog.json');
    const raw = JSON.parse(readFileSync(path, 'utf8')) as ScenarioCatalog;
    if (!raw.defaultScenarioId || !Array.isArray(raw.scenarios) || raw.scenarios.length === 0) {
        throw new Error(`Invalid scenario catalog: ${path}`);
    }
    return raw;
}

export function scenarioIds(catalog: ScenarioCatalog): string[] {
    return catalog.scenarios.map((s) => s.id);
}

export function toCamelId(scenarioId: string): string {
    return scenarioId.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

function loreSourceExists(loreRoot: string, id: string): boolean {
    return (
        existsSync(join(loreRoot, id, 'chunks.json')) ||
        existsSync(join(loreRoot, id, 'raw', 'lore.md'))
    );
}

export function collectScenarioValidationErrors(dataRoot: string): string[] {
    const errors: string[] = [];
    const scenariosDir = join(dataRoot, 'scenarios');
    const loreRoot = join(dataRoot, 'lore');
    const mapsRoot = join(dataRoot, 'maps');
    const assetsDir = join(scenariosDir, 'assets');

    let catalog: ScenarioCatalog;
    try {
        catalog = loadScenarioCatalog(dataRoot);
    } catch (e) {
        return [e instanceof Error ? e.message : String(e)];
    }

    const catalogIds = new Set<string>();
    for (const entry of catalog.scenarios) {
        if (catalogIds.has(entry.id)) {
            errors.push(`Duplicate catalog scenario id: ${entry.id}`);
        }
        catalogIds.add(entry.id);

        const scenarioJson = join(scenariosDir, `${entry.id}.json`);
        if (!existsSync(scenarioJson)) {
            errors.push(`Missing scenario JSON: ${scenarioJson}`);
        } else {
            const scenario = JSON.parse(readFileSync(scenarioJson, 'utf8')) as {
                id?: string;
                lorePackId?: string;
                initialSceneImageUrl?: string;
            };
            if (scenario.id !== entry.id) {
                errors.push(`Scenario JSON id mismatch for ${entry.id}: got ${scenario.id}`);
            }
            if (scenario.lorePackId !== entry.id) {
                errors.push(
                    `Scenario ${entry.id}: lorePackId must match id (got ${scenario.lorePackId})`
                );
            }
            if ('initialSceneImageUrl' in scenario) {
                errors.push(
                    `Scenario ${entry.id}: remove initialSceneImageUrl (use scenarioCoverImageUrl)`
                );
            }
        }

        const constraintsJson = join(scenariosDir, `${entry.id}.level-constraints.json`);
        if (!existsSync(constraintsJson)) {
            errors.push(`Missing level constraints: ${constraintsJson}`);
        }

        if (!loreSourceExists(loreRoot, entry.id)) {
            errors.push(`Missing lore pack for ${entry.id} (chunks.json or raw/lore.md)`);
        }

        const manifestJson = join(mapsRoot, entry.id, 'manifest.json');
        if (!existsSync(manifestJson)) {
            errors.push(`Missing map manifest: ${manifestJson}`);
        }

        const coverWebp = join(assetsDir, `${entry.id}.webp`);
        if (!existsSync(coverWebp)) {
            errors.push(`Missing cover asset: ${coverWebp}`);
        }
    }

    if (!catalogIds.has(catalog.defaultScenarioId)) {
        errors.push(
            `defaultScenarioId "${catalog.defaultScenarioId}" is not in catalog scenarios`
        );
    }

    for (const file of readdirSync(scenariosDir)) {
        if (!file.endsWith('.json')) continue;
        if (file === 'catalog.json' || file.endsWith('.level-constraints.json')) continue;
        const id = file.replace(/\.json$/, '');
        if (!catalogIds.has(id)) {
            errors.push(`Scenario JSON ${file} is not listed in catalog.json`);
        }
    }

    return errors;
}
