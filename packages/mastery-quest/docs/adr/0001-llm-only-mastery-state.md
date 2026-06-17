# ADR-0001: LLM-Only Mastery State

**Status**: Accepted  
**Date**: 2026-06-16  
**Context**: Mastery Quest game architecture

## Context

Mastery Quest maintains per-student mastery percentages across 3–9 sub-skills. These percentages drive the leaderboard, advancement to the next sub-skill, and the "mastered" milestone events. They need to be accurate, deterministic, and auditable.

Two approaches were considered:

1. **Extract deltas from teacher narrative**: Parse the AI teacher's text response to detect positive/negative feedback, then apply a heuristic delta.
2. **Structured evaluation phase**: Run a separate, dedicated LLM call that returns a Zod-validated JSON object containing the exact `masteryDelta` and `subSkillId`.

## Decision

We use approach 2: **all mastery state changes come exclusively from the Zod-validated JSON output of `evaluationPhase.ts`** (Phase 1 of the teacher turn pipeline).

The evaluation LLM call uses a small, fast model (`llama-3.1-8b-instruct-fast` by default) with a strict JSON-only prompt and Zod schema validation. The `masteryPhase.ts` function applies these validated deltas deterministically, with no further LLM input.

## Consequences

- **Positive**: Mastery is reliable and auditable. A student's progress cannot be accidentally corrupted by an encouraging or misleading phrase in the narrative.
- **Positive**: The narrative model (Phase 2) is free to be creative and adaptive without worrying that its wording will affect scores.
- **Positive**: Phase 3 (mastery sync) is pure TypeScript — fast, testable, and deterministic.
- **Negative**: Two LLM calls per student turn instead of one. The evaluation call uses a smaller, faster model to keep latency reasonable.
- **Constraint**: Agents and developers must not add mastery-inference logic to Phase 3 or anywhere in the session. If evaluation quality is wrong, improve the Phase 1 prompts in `worker/prompts/evaluationPrompts.ts`.

## Related

- AGENTS.md in this package enforces this rule for AI coding agents.
- This pattern mirrors the D&D package's `ADR-0001: LLM-only bookkeeping state`.
