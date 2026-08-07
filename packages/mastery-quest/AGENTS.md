# Mastery Quest — Agent Instructions

**Scope:** This file applies only when working under `packages/mastery-quest`. It does not inherit or override [Depths & Dragons AGENTS.md](../depths-and-dragons/AGENTS.md). Hierarchy: [../../AGENTS.md](../../AGENTS.md).

## Overview

AI teaching game where students race to mastery on a configurable topic. An LLM evaluation phase emits structured mastery deltas; a session worker runs per-student adaptive instruction over WebSockets.

**Tech stack:** SvelteKit 2 / Svelte 5, TypeScript, Cloudflare Pages + Workers / Durable Objects, `multiplayer-framework`, Mastery Quest session worker (LLM), shared types/logic in `mastery-quest-core`.

This file gives coding agents the critical rules they must follow when working in this package.

## LLM-Only Mastery State (Non-Negotiable)

**Rule**: Mastery percentages and `consecutiveMisses` are updated exclusively from the Zod-validated output of the Evaluation Phase LLM call (`evaluationPhase.ts`). They are **never** derived by parsing the teacher's narrative text, counting words, or applying regex to streaming tokens.

**Why**: The teacher's narrative is intentionally vague and adaptive. A student getting a "good try" message may still have answered incorrectly. The only reliable signal is the structured JSON from Phase 1.

**What to do instead**: If the mastery progression feels wrong, improve the evaluation prompts in `worker/prompts/evaluationPrompts.ts`. Do not add string-matching logic to `masteryPhase.ts` or anywhere in the session.

## Sub-Skill IDs Are Stable

Sub-skill IDs are set at classroom creation and stored in `game.mq.subSkills[].id`. Never rename a sub-skill ID mid-classroom. If sub-skills need adjustment, the host should create a new classroom.

## Classroom Join Model

The host is always an Observer (slot 0), never a student. There is no “Start now”; the classroom becomes ACTIVE when the first student joins. Individual mastery does not complete the classroom — expiration does. Students and observers join via role-gated invite tokens (or public lobby for students on public classrooms).

## Observer Isolation

Observers receive the full unfiltered game state. Students receive only their own `chatHistory` plus broadcasts. This filtering happens in `filterGameRecordForSlot` (in `mastery-quest-core`). Do not bypass this by sending full state to student WebSocket connections.

## Per-Student Concurrency

The `TurnDebounce` is keyed by `gameId:slotIndex`. Each student gets an independent queue. Do not share a single debounce timer across students. Do not block one student's turn waiting for another's.

## Mastery Threshold Crossings

Sub-skill mastery is considered reached when `state.subSkillMastery[subSkillId] >= game.mq.masteryThreshold`. Overall / topic mastery is reached when **every** sub-skill meets that threshold (`areAllSubSkillsMastered`). The displayed overall % remains the mean of sub-skill scores. These comparisons use `>=`, not `>`.

## Image Generation Is Optional

Image generation (`shouldGenerateImage: true` from Phase 1) is fire-and-forget after the turn completes. Never block the teacher turn waiting for an image. A null result from `generateConceptImage` is not an error.

## Port Assignments (Local Dev)

| Service                                  | Port |
| ---------------------------------------- | ---- |
| Shared multiplayer worker                | 8787 |
| D&D session worker                       | 8788 |
| Tank Battle room worker                  | 8789 |
| Mastery Quest session worker             | 8790 |
| Mastery Quest Pages app (Vite dev)       | 5178 |
| Mastery Quest Pages app (wrangler proxy) | 5178 |
