import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    loadGameConfiguration,
    saveGameConfiguration
} from './gameConfigStorage';

const STORAGE_KEY = 'sudoku_race_game_config';

describe('gameConfigStorage', () => {
    let store: Map<string, string>;

    beforeEach(() => {
        store = new Map();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, v),
            removeItem: (k: string) => store.delete(k)
        });
    });

    it('returns defaults when nothing is stored', () => {
        expect(loadGameConfiguration()).toEqual({
            maxPlayers: 2,
            playMode: 'competitive',
            difficulty: 'medium',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: true,
            allowPencilMarks: true,
            allowCellNotes: false,
            mistakeLimit: 5
        });
    });

    it('round-trips a full configuration', () => {
        const config = {
            maxPlayers: 4,
            playMode: 'collaborative' as const,
            difficulty: 'hard' as const,
            gridSize: 16 as const,
            allowValidation: true,
            showValidationReasons: true,
            allowPencilMarks: false,
            allowCellNotes: true,
            mistakeLimit: 10 as const
        };
        saveGameConfiguration(config);
        expect(JSON.parse(store.get(STORAGE_KEY)!)).toEqual(config);
        expect(loadGameConfiguration()).toEqual(config);
    });

    it('forces showValidationReasons to match allowValidation', () => {
        const config = {
            maxPlayers: 4,
            playMode: 'collaborative' as const,
            difficulty: 'hard' as const,
            gridSize: 16 as const,
            allowValidation: false,
            showValidationReasons: true,
            allowPencilMarks: false,
            allowCellNotes: false,
            mistakeLimit: 20 as const
        };
        saveGameConfiguration(config);
        expect(loadGameConfiguration()).toEqual({
            ...config,
            showValidationReasons: false
        });
        saveGameConfiguration({ ...config, allowValidation: true, showValidationReasons: false });
        expect(loadGameConfiguration()).toEqual({
            ...config,
            allowValidation: true,
            showValidationReasons: true
        });
    });

    it('clamps and normalizes invalid stored values', () => {
        store.set(
            STORAGE_KEY,
            JSON.stringify({
                maxPlayers: 99,
                playMode: 'not-a-mode',
                difficulty: 'nightmare',
                gridSize: 7,
                allowValidation: 'yes',
                showValidationReasons: 'yes',
                allowPencilMarks: 1,
                mistakeLimit: 7
            })
        );
        expect(loadGameConfiguration()).toEqual({
            maxPlayers: 6,
            playMode: 'competitive',
            difficulty: 'medium',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: true,
            allowPencilMarks: true,
            allowCellNotes: false,
            mistakeLimit: 5
        });
    });
});
