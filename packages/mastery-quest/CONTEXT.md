# Mastery Quest — Domain Glossary

This is the ubiquitous language for the Mastery Quest AI teaching game. Maintain this file when introducing or renaming player-facing concepts.

## Core Entities

**Mastery Quest** — The game. An AI-powered multiplayer learning race where students compete to achieve mastery of a configurable topic.

**Classroom** — A game session. Each classroom has one topic, a set of sub-skills, and up to 6 students plus up to 6 observers. Corresponds to a `MasteryQuestGameRecord`.

**Host** — The creator of a classroom. Must have a verified email. Sets the topic, sub-skills, teacher style, and game options. Does not participate as a student.

**Student** — A participant who receives instruction, answers questions, and earns mastery. There are 1–6 students per classroom. Identified by `slotIndex` and a `claimId` stored locally in the browser.

**Observer** — A read-only participant who can watch all student progress and the full unfiltered chat feed. Cannot send answers. Identified by `playerRoles[slotIndex] === 'observer'`.

**AI Teacher** — The LLM-powered instructor. Evaluates each student's answers, generates personalized responses, and triggers broadcast explanations when multiple students share a misconception.

## Learning Concepts

**Topic** — The subject of a classroom (e.g. "Arithmetic with Integers"). Chosen from curated presets or entered as free text. Set at game creation and never changed.

**Sub-Skill** — One specific, teachable component of the topic (e.g. "Adding negative numbers"). A topic has 3–9 sub-skills ordered from prerequisite to advanced. A student must master each sub-skill to achieve overall mastery.

**Mastery** — A percentage 0–100 representing how well a student has demonstrated a sub-skill. Derived from the `masteryDelta` values emitted by the evaluation LLM phase. **Never inferred from narrative text** (see AGENTS.md).

**Mastery Threshold** — The percentage a student must reach on a sub-skill before advancing to the next one. Default 80%. Configurable per classroom.

**Overall Mastery** — The arithmetic mean of all sub-skill mastery percentages for a student (shown on the leaderboard). A student **wins / has mastered the topic** when **every** sub-skill is at or above the mastery threshold — not merely when the mean crosses the threshold. That prevents inflated early scores from counting as a win before later skills are finished, and prevents a capped final skill from blocking progress when every skill is already checked off.

**Mastery Level** — A Bloom's taxonomy-inspired label for a student's depth of understanding of their current sub-skill: `recall → comprehension → application → analysis`. Used by the AI Teacher to calibrate question difficulty.

**Struggling** — A student is struggling when they have 3 or more consecutive incorrect answers (`consecutiveMisses >= STRUGGLE_THRESHOLD`). The AI Teacher adapts: simpler explanations, analogies, hints. Observers see a warning indicator on the student's panel.

## Instruction

**Teaching Message** — A single message in the chat feed. Has `role` (teacher or student), `broadcast` flag, `targetSlot`, and optional `subSkillId` and `imageUrl`.

**Broadcast Message** — A teaching message visible to all students and observers (`broadcast: true`, `targetSlot: null`). Generated when the AI Teacher detects a widespread misconception, or as a class-wide announcement.

**Individual Message** — A teaching message directed to a single student (`broadcast: false`, `targetSlot: slotIndex`). Private to that student and observers.

**Ask** — A student switches the chat composer to Ask mode and sends a `question` message when confused. Clarification turns do not change mastery; the AI Teacher explains, then continues with the lesson.

**Answer** — A student submits a graded attempt via Answer mode (`answer` message). Evaluation applies a mastery delta.
**Concept Image** — An AI-generated diagram attached to a teaching message when a visual would help clarify a concept. Stored in R2 and served via the session worker.

## Teacher Styles

**Encouraging** — Warm and positive. Celebrates effort. Suitable for beginners and mixed-ability groups.

**Neutral** — Clear and direct. Professional. Good default.

**Socratic** — Guides students to the answer through probing questions rather than direct explanation.

**Game-show** — High-energy, dramatic, competitive commentary. Best for engaged older students.

## Turn Pipeline

**Evaluation Phase** — First phase of a teacher turn. The LLM produces structured JSON (Zod-validated) containing `correct`, `masteryDelta`, `subSkillId`, `misconception`, `triggerBroadcast`, `nextSubSkillId`, `shouldGenerateImage`. **This is the only source of mastery updates.**

**Response Phase** — Second phase. The LLM streams a natural-language response to the student. If `triggerBroadcast`, also generates a broadcast explanation. Both stream in real-time to connected WebSockets.

**Mastery Sync Phase** — Third phase (no LLM). Applies `masteryDelta` deterministically, checks threshold crossings, advances `currentSubSkillId`, emits `subSkillMastered` / `studentMastered` events, and saves the game.

## Game Lifecycle

**PENDING** — Lobby state. Game exists; students can join. Host can start manually or game auto-starts when all named slots are filled.

**ACTIVE** — Students are being taught. Teacher turns are running per-student concurrently.

**COMPLETED** — At least one student achieved overall mastery, OR all students disconnected (winner = highest `overallMastery`).

## Multiplayer Infrastructure

**Session Worker** — `mastery-quest-session` Durable Object worker on port 8790. One DO instance per `gameId`. Manages WebSocket connections, per-student `TurnDebounce` queues, and the 3-phase teacher turn pipeline.

**Pages App** — SvelteKit Cloudflare Pages app on port 5178. Serves the lobby, configure page, and game UI. Handles REST API routes for game creation, joining, and sub-skill generation.

**Slot Index** — Zero-based integer identifying a player's position in the `players[]` array. Stable for the lifetime of the game. Used as the WebSocket routing key.

**Claim ID** — A UUID stored in the player's browser (`localStorage`) that authenticates their ownership of a slot. Prevents slot hijacking without server-side login for students.
