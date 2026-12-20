import { describe, expect, it } from 'vitest';
import {
    cellCenterCss,
    drawEraserIndicator,
    drawPaintIndicators,
    drawPenIndicator,
    visiblePaintIndicators
} from './paintIndicators';
import type { Player, SeatRuntime } from '#lib/game/entities/gameTypes.js';

function seat(
    slotIndex: number,
    overrides: Partial<SeatRuntime['paintIndicator']> & { paintMode?: 'build' | 'destroy' } = {}
): SeatRuntime {
    return {
        slotIndex,
        power: 100,
        paintMode: overrides.paintMode ?? 'build',
        paintIndicator: {
            cell: overrides.cell ?? 0,
            mode: overrides.mode ?? 'build',
            active: overrides.active ?? false
        },
        active: true
    };
}

function players(): Player[] {
    return [
        {
            slotIndex: 0,
            name: 'A',
            color: '#51B8FF',
            isAI: false,
            stealVolume: 0,
            ownDrained: 0
        },
        {
            slotIndex: 1,
            name: 'B',
            color: '#FF6B6B',
            isAI: false,
            stealVolume: 0,
            ownDrained: 0
        },
        {
            slotIndex: 2,
            name: 'CPU',
            color: '#7CFF6B',
            isAI: true,
            difficulty: 'easy',
            stealVolume: 0,
            ownDrained: 0
        }
    ];
}

describe('visiblePaintIndicators', () => {
    it('includes every active seat indicator, including local and AI', () => {
        const seats = [
            seat(0, { active: true, cell: 10, mode: 'build' }),
            seat(1, { active: true, cell: 20, mode: 'destroy' }),
            seat(2, { active: true, cell: 30, mode: 'build' })
        ];
        expect(visiblePaintIndicators(seats, players())).toEqual([
            { slotIndex: 0, color: '#51B8FF', cell: 10, mode: 'build' },
            { slotIndex: 1, color: '#FF6B6B', cell: 20, mode: 'destroy' },
            { slotIndex: 2, color: '#7CFF6B', cell: 30, mode: 'build' }
        ]);
    });

    it('skips inactive indicators and missing paintIndicator', () => {
        const seats: SeatRuntime[] = [
            seat(1, { active: false, cell: 5 }),
            { slotIndex: 0, power: 100, paintMode: 'build' } as SeatRuntime
        ];
        expect(visiblePaintIndicators(seats, players())).toEqual([]);
    });
});

describe('cellCenterCss', () => {
    it('maps cell index to canvas center with y from bottom', () => {
        // cell 0 → i=0,j=0 bottom-left; on 80px canvas with n=80 → (0.5, 79.5)
        expect(cellCenterCss(0, 80, 80, 80)).toEqual({ x: 0.5, y: 79.5 });
        // cell at i=1,j=0
        expect(cellCenterCss(1, 80, 80, 80)).toEqual({ x: 1.5, y: 79.5 });
    });
});

describe('drawPaintIndicators', () => {
    it('draws pen for build and eraser for destroy without throwing', () => {
        const calls: string[] = [];
        const ctx = {
            save: () => calls.push('save'),
            restore: () => calls.push('restore'),
            translate: () => undefined,
            rotate: () => undefined,
            beginPath: () => undefined,
            moveTo: () => undefined,
            lineTo: () => undefined,
            quadraticCurveTo: () => undefined,
            closePath: () => undefined,
            fill: () => undefined,
            stroke: () => undefined,
            fillRect: () => undefined,
            arc: () => undefined,
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
            shadowColor: '',
            shadowBlur: 0
        } as unknown as CanvasRenderingContext2D;

        drawPenIndicator(ctx, 10, 10, '#51B8FF', 16);
        drawEraserIndicator(ctx, 20, 20, '#FF6B6B', 16);
        expect(calls.filter(c => c === 'save')).toHaveLength(2);
        expect(calls.filter(c => c === 'restore')).toHaveLength(2);

        drawPaintIndicators(
            ctx,
            [
                { slotIndex: 0, color: '#51B8FF', cell: 0, mode: 'build' },
                { slotIndex: 1, color: '#FF6B6B', cell: 5, mode: 'destroy' }
            ],
            400,
            400,
            80
        );
        expect(calls.filter(c => c === 'save')).toHaveLength(4);
    });
});
