# Code Cracker: Secret in result dialog + cracked-row highlight

Date: 2026-11-23  
Package: `packages/code-cracker`  
Status: approved

## Goal

1. Show the Secret pegs in the game-over result dialog when a Guesser cracks the code.
2. Highlight the winning guess row (static always; short peg pulse only when the crack is observed live).
3. Reveal the Secret to all viewers on any `COMPLETED` match (including resign / no-winner), without opening the result dialog for no-winner endings.

## Decisions

| Topic | Choice |
| ----- | ------ |
| Dialog trigger | Unchanged: cracked win only (`COMPLETED` + winner + not dismissed) |
| Dialog content | Add Secret `PegRow` below body copy |
| Secret redaction | On `COMPLETED`, leave `secret` intact for all viewers |
| Master bar force-reveal | Any `COMPLETED` (including `noWinner`) |
| Guesser no-winner UI | GuesserNav Secret area shows pegs when completed + secret present (no dialog) |
| Cracked-row identify | Scored guess with perfect black count (`black === positions`) |
| Static highlight | Always when that row is visible on a solved board |
| Pulse | Short celebration only when viewer observes ACTIVE → COMPLETED with a winner (or own board → solved live); then static. No pulse on cold load |

## Out of scope

- Opening a result dialog for resign / no-winner endings
- Changing other-board redaction (still strip other guessers’ rows)
- Rematch / new-match behavior beyond restoring ACTIVE hide defaults
