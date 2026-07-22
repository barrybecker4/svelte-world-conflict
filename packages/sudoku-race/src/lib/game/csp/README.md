# CSP (Constraint Satisfaction Problem)

This folder is the **puzzle engine** for Sudoku Race: a Norvig-style constraint solver used to generate, solve, and verify unique solutions. It is not multiplayer / lobby / set-cell rules — those live under `lifecycle/`, `play/`, and `wire/`.

## What “CSP” means here

Sudoku is modeled as a classic CSP:

| CSP idea | In this code |
| -------- | ------------ |
| **Variable** | One cell (`CellKey`, e.g. `"3,4"`) |
| **Domain** | Digits still allowed for that cell (`Set<number>` in a `ValuesMap`) |
| **Constraints** | Each row, column, and box (**unit**) must contain each digit once |
| **Peers** | All other cells that share a unit with a given cell |

Search tries digit assignments; **constraint propagation** (`assign` / `eliminate`) shrinks domains after each choice. Empty domains mean contradiction (`null`). The next undecided cell is chosen by **MRV** (minimum remaining values — fewest candidates first).

Works for **4×4**, **9×9**, and **16×16** via `BaseSize` 2 / 3 / 4.

## Files

| File | Role |
| ---- | ---- |
| [`types.ts`](./types.ts) | `ValuesMap`, `GridComponents` (including `unitsByCell`) |
| [`components.ts`](./components.ts) | Cached units, units-by-cell, peers, digits per grid size |
| [`propagation.ts`](./propagation.ts) | `assign` / `eliminate` (constraint propagation) |
| [`mrv.ts`](./mrv.ts) | Pick next cell for search (MRV) |
| [`values.ts`](./values.ts) | Grid ↔ `ValuesMap` conversion |

Callers:

- [`../puzzle/solver.ts`](../puzzle/solver.ts) — `search`, `solveGrid`, `countSolutions`, `generateFullSolution`
- [`../puzzle/generator.ts`](../puzzle/generator.ts) — carve unique puzzles from a full solution
- [`../candidates.ts`](../candidates.ts) — pencil-mark candidates from the same domains

Domain glossary: [`../../../../CONTEXT.md`](../../../../CONTEXT.md) (Puzzle generation).

## Further reading

- [Solving Every Sudoku Puzzle](https://norvig.com/sudoku.html) — Peter Norvig; the `assign` / `eliminate` / search approach this module follows
- [Constraint satisfaction problem (Wikipedia)](https://en.wikipedia.org/wiki/Constraint_satisfaction_problem) — general CSP background
- [Minimum remaining values (MRV) heuristic](https://en.wikipedia.org/wiki/Look-ahead_(artificial_intelligence)#Minimum_remaining_values) — why we pick the most constrained cell next
