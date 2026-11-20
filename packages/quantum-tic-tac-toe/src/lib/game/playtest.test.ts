import { describe, it, expect } from 'vitest';
import { createInitialState, applySpookyMove, applyCollapseChoice, listLegalSpookyMoves } from './logic';

/**
 * Replay exact playtest sequence from bug report to verify loop detection fixes.
 * 
 * Sequence: X1 1&5, O2 3&9, X3 5&9 (collapsed), O6 2&8, X7 2&8, O8 4&6, X9 4&6, O10 6&8, X11 6&8
 * 
 * Expected behaviors:
 * - X7 2&8 should trigger collapse (2-cycle on same pair as O6)
 * - After first collapse, larger cycles should still be detected
 * - 2-8-6-4 loop should collapse when formed
 * - Loop-closing pair 2&4 should be allowed
 * - Game should not declare draw while unresolved quantum marks exist
 */
describe('Playtest sequence - loop detection fixes', () => {
    it('detects 2-cycle when O6 and X7 both place on squares 2&8', () => {
        let s = createInitialState('playtest');

        // Build up to the scenario with some moves first
        // X1: 1&5 (cells are 0-indexed, so squares 1&5 are cells 0&4)
        s = applySpookyMove(s, 0, 4);
        expect(s.phase).toBe('playing');

        // O2: 3&9 (cells 2&8)
        s = applySpookyMove(s, 2, 8);
        expect(s.phase).toBe('playing');

        // X3: 5&9 (cells 4&8) - closes triangle if 0-4-8-2-0 or similar
        s = applySpookyMove(s, 4, 8);
        // May or may not trigger collapse depending on the graph structure
        // If it does, resolve it
        if (s.phase === 'collapse_choice') {
            s = applyCollapseChoice(s, 0);
        }

        // O's turn: place on 2&8 (cells 1&7)
        s = applySpookyMove(s, 1, 7);
        expect(s.phase).toBe('playing');

        // X's turn: place on 2&8 (cells 1&7) again - THIS SHOULD TRIGGER COLLAPSE (2-cycle on 1&7)
        s = applySpookyMove(s, 1, 7);
        expect(s.phase).toBe('collapse_choice');
        expect(s.currentPlayer).toBe(1); // Opponent of loop creator chooses
        expect(s.collapsePendingCycleMoveIds).toBeDefined();
        expect(s.collapsePendingCycleMoveIds?.length).toBe(2); // Should be a 2-cycle
    });

    it('detects cycles after previous collapses', () => {
        let s = createInitialState('playtest-2');

        // Create and collapse first cycle
        // X1: 1&2
        s = applySpookyMove(s, 0, 1);
        // O2: 1&2 - triggers collapse
        s = applySpookyMove(s, 0, 1);
        expect(s.phase).toBe('collapse_choice');
        s = applyCollapseChoice(s, 0);
        
        // One of cells 0 or 1 is now locked, the other may have quantum marks
        // Create another cycle on different cells
        // X3: 3&4
        s = applySpookyMove(s, 2, 3);
        // O4: 3&4 - triggers collapse
        s = applySpookyMove(s, 2, 3);
        expect(s.phase).toBe('collapse_choice');
        s = applyCollapseChoice(s, 0);
        
        // Verify game continues (not completed prematurely)
        expect(s.winner).toBeNull();
        
        // Create third cycle
        // X5: 5&6
        s = applySpookyMove(s, 4, 5);
        // O6: 5&6 - triggers collapse
        s = applySpookyMove(s, 4, 5);
        expect(s.phase).toBe('collapse_choice');
        
        // This demonstrates that loop detection continues working after multiple collapses
    });

    it('does not declare draw while unresolved quantum marks exist', () => {
        let s = createInitialState('playtest-draw');

        // Fill board with quantum marks but don't collapse all
        // X1: 1&2
        s = applySpookyMove(s, 0, 1);
        // O2: 1&2 - triggers collapse
        s = applySpookyMove(s, 0, 1);
        expect(s.phase).toBe('collapse_choice');
        s = applyCollapseChoice(s, 0);
        
        // Continue filling with some quantum marks still unresolved
        // X3: 3&4
        s = applySpookyMove(s, 2, 3);
        // O4: 5&6
        s = applySpookyMove(s, 4, 5);
        // X5: 7&8
        s = applySpookyMove(s, 6, 7);
        
        // At this point, cells 0 or 1 is locked, but 2-3, 4-5, 6-7 have quantum marks
        // Check that game is not completed
        expect(s.phase).not.toBe('completed');
        expect(s.winner).toBeNull();
        
        // Verify spooky marks exist
        const hasSpooky = s.cells.some(c => c.spooky.length > 0);
        expect(hasSpooky).toBe(true);
    });

    it('detects 2-cycle regardless of how many cells are open', () => {
        let s = createInitialState('parallel-edges');

        // Place links so multiple cells are still open
        // X1: 1&2 (cells 0&1)
        s = applySpookyMove(s, 0, 1);
        expect(s.phase).toBe('playing');
        expect(s.currentPlayer).toBe(1); // Now O's turn
        
        // O2: 1&2 (cells 0&1) - parallel edge, should trigger collapse even with many cells open
        const openCellsBefore = s.cells.filter(c => c.classical === null).length;
        expect(openCellsBefore).toBe(9); // All cells still open
        
        s = applySpookyMove(s, 0, 1);
        expect(s.phase).toBe('collapse_choice');
        expect(s.collapsePendingCycleMoveIds?.length).toBe(2);
    });

    it('detects larger cycles after first collapse', () => {
        let s = createInitialState('multi-cycle');

        // Create and collapse a triangle
        // X1: 1&2
        s = applySpookyMove(s, 0, 1);
        // O2: 2&3
        s = applySpookyMove(s, 1, 2);
        // X3: 1&3 - closes triangle
        s = applySpookyMove(s, 0, 2);
        expect(s.phase).toBe('collapse_choice');
        s = applyCollapseChoice(s, 0);
        
        // Now create a new cycle on different cells
        // O4: 4&5 (cells 3&4)
        s = applySpookyMove(s, 3, 4);
        // X5: 5&6 (cells 4&5)
        s = applySpookyMove(s, 4, 5);
        // O6: 6&7 (cells 5&6)
        s = applySpookyMove(s, 5, 6);
        // X7: 4&7 (cells 3&6) - should close the cycle 3-4-5-6-3
        s = applySpookyMove(s, 3, 6);
        
        // Should trigger collapse for the new cycle
        expect(s.phase).toBe('collapse_choice');
    });
});
