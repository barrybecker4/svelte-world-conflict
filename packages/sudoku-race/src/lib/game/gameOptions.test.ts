import { describe, expect, it } from 'vitest';
import { clampMaxPlayers, resolveCreateGameOptions } from './gameOptions';

describe('gameOptions', () => {
    it('clamps max players', () => {
        expect(clampMaxPlayers(0)).toBe(1);
        expect(clampMaxPlayers(99)).toBe(6);
    });

    it('resolves create-game options from partial body', () => {
        const opts = resolveCreateGameOptions({
            maxPlayers: 3,
            playMode: 'collaborative',
            difficulty: 'hard',
            gridSize: 16,
            allowValidation: false,
            showValidationReasons: true,
            allowPencilMarks: false,
            allowCellNotes: false,
            mistakeLimit: 10
        });
        expect(opts.maxPlayers).toBe(3);
        expect(opts.playMode).toBe('collaborative');
        expect(opts.difficulty).toBe('hard');
        expect(opts.gridSize).toBe(16);
        expect(opts.allowValidation).toBe(false);
        expect(opts.showValidationReasons).toBe(false);
        expect(opts.allowPencilMarks).toBe(false);
        expect(opts.allowCellNotes).toBe(false);
        expect(opts.mistakeLimit).toBe(10);
    });

    it('keeps showValidationReasons only when allowValidation is on', () => {
        expect(
            resolveCreateGameOptions({
                allowValidation: true,
                showValidationReasons: true
            }).showValidationReasons
        ).toBe(true);
        expect(
            resolveCreateGameOptions({
                allowValidation: false,
                showValidationReasons: true
            }).showValidationReasons
        ).toBe(false);
    });

    it('resolves grid size 4', () => {
        const opts = resolveCreateGameOptions({ gridSize: 4 });
        expect(opts.gridSize).toBe(4);
    });

    it('uses defaults for missing body fields', () => {
        const opts = resolveCreateGameOptions({});
        expect(opts.maxPlayers).toBe(2);
        expect(opts.playMode).toBe('competitive');
        expect(opts.gridSize).toBe(9);
        expect(opts.allowValidation).toBe(true);
        expect(opts.showValidationReasons).toBe(false);
        expect(opts.allowPencilMarks).toBe(true);
        expect(opts.allowCellNotes).toBe(false);
        expect(opts.mistakeLimit).toBe(5);
    });

    it('resolves allowCellNotes when provided', () => {
        expect(resolveCreateGameOptions({ allowCellNotes: true }).allowCellNotes).toBe(true);
    });

    it('resolves mistakeLimit including unlimited', () => {
        expect(resolveCreateGameOptions({ mistakeLimit: 20 }).mistakeLimit).toBe(20);
        expect(resolveCreateGameOptions({ mistakeLimit: 0 }).mistakeLimit).toBe(0);
        expect(resolveCreateGameOptions({ mistakeLimit: 7 }).mistakeLimit).toBe(5);
    });
});
