# Mastery Quest — Domain Glossary

This is the ubiquitous language for the Mastery Quest AI teaching classroom. Maintain this file when introducing or renaming player-facing concepts.

## Core Entities

**Mastery Quest** — The product. An AI-powered multiplayer learning classroom where students work toward mastery of a configurable topic at their own pace.
_Avoid_: Game (prefer Classroom for a session)

**Classroom** — A learning session. Each classroom has one topic, a set of sub-skills, up to 12 students, and observers equal to max students + 1 (host plus one parent/guardian per student). Corresponds to a `MasteryQuestGameRecord`.
_Avoid_: Game lobby, match

**Host** — The creator of a classroom. Must have a verified email. Sets the topic, sub-skills, teacher style, visibility, capacity, and expiration. Joins as an Observer (never as a Student). Shares student and observer invite links.

**Student** — A participant who receives instruction, answers questions, and earns mastery. There are 1–12 student seats per classroom. Identified by `slotIndex` and a `claimId` stored locally in the browser. Teaching for a student begins when they join.

**Observer** — A read-only participant who can watch student progress and discussion threads (Overview plus per-student tabs). Cannot send answers. The host is always an Observer. Additional observers join via the observer invite link. Identified by `playerRoles[slotIndex] === 'observer'`.
_Avoid_: Spectator

**AI Teacher** — The LLM-powered instructor. Evaluates each student's answers, generates personalized responses, and triggers broadcast explanations when multiple students share a misconception.

**Visibility** — Whether a classroom is discoverable in the public lobby: `public` or `private`. Default is private. Private classrooms are joined only via invite links.

**Student Invite Link** / **Observer Invite Link** — Role-gated join URLs backed by unguessable invite tokens. A student link cannot claim an Observer seat. Public lobby Join seats students without requiring the student token.

## Learning Concepts

**Topic** — The subject of a classroom (e.g. "Arithmetic with Integers"). Chosen from curated presets or entered as free text. Set at classroom creation and never changed.

**Sub-Skill** — One specific, teachable component of the topic (e.g. "Adding negative numbers"). A topic has 3–9 sub-skills ordered from prerequisite to advanced. A student must master each sub-skill to achieve overall mastery.

**Mastery** — A percentage 0–100 representing how well a student has demonstrated a sub-skill. Derived from the `masteryDelta` values emitted by the evaluation LLM phase. **Never inferred from narrative text** (see AGENTS.md).

**Mastery Threshold** — The percentage a student must reach on a sub-skill before advancing to the next one. Default 80%. Configurable per classroom.

**Overall Mastery** — The arithmetic mean of all sub-skill mastery percentages for a student (shown on the leaderboard). A student **has mastered the topic** when **every** sub-skill is at or above the mastery threshold — not merely when the mean crosses the threshold. Individual mastery does not close the classroom.

**Mastery Level** — A Bloom's taxonomy-inspired label for a student's depth of understanding of their current sub-skill: `recall → comprehension → application → analysis`. Used by the AI Teacher to calibrate question difficulty.

**Struggling** — A student is struggling when they have 3 or more consecutive incorrect answers (`consecutiveMisses >= STRUGGLE_THRESHOLD`). The AI Teacher adapts: simpler explanations, analogies, hints. Observers see a warning indicator on the student's panel.

## Instruction

**Teaching Message** — A single message in the chat feed. Has `role` (teacher or student), `broadcast` flag, `targetSlot`, and optional `subSkillId` and `imageUrl`.

**Broadcast Message** — A teaching message visible to all students and observers (`broadcast: true`, `targetSlot: null`). Includes the class-wide introduction generated once when the classroom becomes ACTIVE, plus later class-wide announcements.

**Individual Message** — A teaching message directed to a single student (`broadcast: false`, `targetSlot: slotIndex`). Private to that student and observers. Each student receives a personal opening (first problem) when they join.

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

**Mastery Sync Phase** — Third phase (no LLM). Applies `masteryDelta` deterministically, checks threshold crossings, advances `currentSubSkillId`, emits `subSkillMastered` / `studentMastered` events, and saves the classroom. Does not mark the classroom COMPLETED.

## Classroom Lifecycle

**PENDING** — Classroom exists; host is an Observer; students and additional observers may join. Becomes ACTIVE when the first student joins. There is no host “Start now” control.

**ACTIVE** — At least one student has joined. Teaching runs per-student concurrently. More students may join until seats are full or the classroom expires. Public classrooms remain listed in the lobby while student seats remain open.

**COMPLETED** — Classroom expired (or otherwise closed). Read-only for a grace period, then purged. Individual student mastery does not complete the classroom. The host may also delete a classroom early from the home screen (public or private); that removes it immediately rather than waiting for expiration and grace purge.

**Expiration** — Host-chosen lifetime of 1–90 days (default 7) from creation. At `expiresAt` the classroom becomes COMPLETED (read-only). After a 7-day grace period it is purged (unless the host already deleted it).

## Multiplayer Infrastructure

**Session Worker** — `mastery-quest-session` Durable Object worker on port 8790. One DO instance per `gameId`. Manages WebSocket connections, per-student `TurnDebounce` queues, and the 3-phase teacher turn pipeline.

**Pages App** — SvelteKit Cloudflare Pages app on port 5178. Serves the lobby, configure page, and classroom UI. Handles REST API routes for classroom creation, joining, host listing/deletion, and sub-skill generation.

**Slot Index** — Zero-based integer identifying a player's position in the `players[]` array. Stable for the lifetime of the classroom. Used as the WebSocket routing key.

**Claim ID** — A UUID stored in the player's browser (`localStorage`) that authenticates their ownership of a slot. Prevents slot hijacking without server-side login for students.
