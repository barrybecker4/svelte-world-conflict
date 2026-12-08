import { browser } from '$app/environment';
import {
    applyLevelResult,
    emptyProgressState,
    levelUnlocked,
    STORAGE_VERSION,
    type CampaignProgressState,
    type LevelProgress
} from './progressModel';
import type { LevelOutcomeFlags, StarCount } from './starRules';

export type { CampaignProgressState, LevelProgress };

const STORAGE_KEY = 'qd_campaign_v1';

function readStorage(): CampaignProgressState {
    if (!browser) return emptyProgressState();
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return emptyProgressState();
        const parsed = JSON.parse(raw) as CampaignProgressState;
        if (parsed.version !== STORAGE_VERSION || typeof parsed.levels !== 'object') {
            return emptyProgressState();
        }
        return parsed;
    } catch {
        return emptyProgressState();
    }
}

function writeStorage(state: CampaignProgressState): void {
    if (!browser) return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // Private mode / quota — progress stays in-memory only.
    }
}

let revision = $state(0);
let data = $state<CampaignProgressState>(emptyProgressState());

function touch() {
    revision += 1;
}

export const campaignProgress = {
    get revision() {
        return revision;
    },
    load() {
        data = readStorage();
        touch();
    },
    save() {
        writeStorage(data);
    },
    reset() {
        data = emptyProgressState();
        writeStorage(data);
        touch();
    },
    getStars(levelId: number): StarCount {
        void revision;
        return data.levels[levelId]?.stars ?? 0;
    },
    isCompleted(levelId: number): boolean {
        void revision;
        return data.levels[levelId]?.completed === true;
    },
    isUnlocked(levelId: number): boolean {
        void revision;
        return levelUnlocked(data, levelId);
    },
    recordResult(levelId: number, flags: LevelOutcomeFlags): StarCount {
        const applied = applyLevelResult(data, levelId, flags);
        data = applied.state;
        writeStorage(data);
        touch();
        return applied.stars;
    },
    snapshot(): CampaignProgressState {
        void revision;
        return {
            version: data.version,
            levels: { ...data.levels }
        };
    }
};

if (browser) {
    campaignProgress.load();
}
