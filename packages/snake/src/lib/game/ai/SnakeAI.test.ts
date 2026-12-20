import { describe, expect, it } from 'vitest';
import { reduceSnake } from '#lib/game/actions/reduce.js';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { adjustConfigForHunger, getAiConfig } from './aiDifficultyConfig';
import { nearestFood, scoreCommittedTurn } from './scoring';
import { processSnakeAI } from './SnakeAI';
import { headingDelta, humanAndBot, placeBot, playingState } from './testHelpers';

describe('processSnakeAI', () => {
    describe('existing regressions', () => {
        it('does not spam turns every tick when seeking food', () => {
            const state = playingState('sn-ai', {
                difficulty: 'medium',
                turnAngleDegrees: 90,
                snakeThickness: 8,
                boardPreset: 'medium'
            });
            state.foods = [{ id: 1, x: 100, y: 100, kind: 'apple' }];

            const snake = state.snakes[1]!;
            let turns = 0;
            let prev = snake.heading;

            for (let i = 0; i < 40; i++) {
                processSnakeAI(state);
                if (snake.heading !== prev) {
                    turns += 1;
                    prev = snake.heading;
                }
            }

            expect(turns).toBeLessThanOrEqual(4);
        });

        it('turns away when straight path hits own body at 90°', () => {
            const state = playingState('sn-ai-body', {
                difficulty: 'medium',
                turnAngleDegrees: 90,
                wrapBoard: true
            });

            const snake = state.snakes[1]!;
            snake.heading = 0;
            snake.length = 200;
            snake.path = [
                { x: 200, y: 200 },
                { x: 120, y: 200 },
                { x: 120, y: 280 },
                { x: 240, y: 280 },
                { x: 240, y: 120 }
            ];

            const before = snake.heading;
            processSnakeAI(state);
            expect(snake.heading).not.toBe(before);
        });
    });

    describe('acute-angle survival', () => {
        // Valid TURN_ANGLE steps are 10..90 by 10 (45 snaps to 50).
        it.each([10, 30, 40, 60] as const)(
            'pivots away from a wall dead-end at %d° (hard)',
            (angle) => {
                const state = playingState(`sn-wall-${angle}`, {
                    difficulty: 'hard',
                    turnAngleDegrees: angle,
                    wrapBoard: false
                });
                // Facing +x into the right wall; open space is -y / +y (prefer either).
                placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
                expect(state.gameplaySettings.turnAngleDegrees).toBe(angle);

                const snake = state.snakes[1]!;
                const before = snake.heading;
                const pivotsNeeded = Math.ceil(90 / angle);
                const emergGap = Math.max(
                    1,
                    Math.ceil(getAiConfig('hard').minTicksBetweenTurns * 0.5 * (angle / 90))
                );

                for (let i = 0; i < pivotsNeeded * (emergGap + 1) + 2; i++) {
                    processSnakeAI(state);
                }

                const delta = Math.abs(headingDelta(before, snake.heading));
                expect(delta).toBeGreaterThanOrEqual((angle * Math.PI) / 180 - 1e-9);
                // Should have rotated toward interior (away from +x into wall).
                expect(Math.abs(Math.cos(snake.heading))).toBeLessThan(0.99);
            }
        );

        it('escapes a corner trap at 30° hard', () => {
            const state = playingState('sn-corner', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false
            });
            // Near bottom-right corner, heading into both walls.
            placeBot(state, 1, {
                x: state.arenaWidth - 60,
                y: state.arenaHeight - 60,
                heading: Math.PI / 4
            });

            const snake = state.snakes[1]!;
            const before = snake.heading;
            processSnakeAI(state);
            expect(snake.heading).not.toBe(before);
        });

        it.each([10, 30] as const)('turns away from own body at %d° hard', (angle) => {
            const state = playingState(`sn-body-${angle}`, {
                difficulty: 'hard',
                turnAngleDegrees: angle,
                wrapBoard: true
            });

            const snake = state.snakes[1]!;
            snake.heading = 0;
            snake.length = 200;
            snake.path = [
                { x: 200, y: 200 },
                { x: 120, y: 200 },
                { x: 120, y: 280 },
                { x: 240, y: 280 },
                { x: 240, y: 120 }
            ];

            const before = snake.heading;
            // 10° may need a short chain; allow a few emergency ticks.
            for (let i = 0; i < 6; i++) {
                processSnakeAI(state);
                if (snake.heading !== before) break;
            }
            expect(snake.heading).not.toBe(before);
        });

        it('does not thrash in open space at 30° hard', () => {
            const state = playingState('sn-open', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false,
                boardPreset: 'medium'
            });
            placeBot(state, 1, {
                x: state.arenaWidth / 2,
                y: state.arenaHeight / 2,
                heading: 0
            });

            const snake = state.snakes[1]!;
            let turns = 0;
            let prev = snake.heading;
            for (let i = 0; i < 40; i++) {
                processSnakeAI(state);
                if (snake.heading !== prev) {
                    turns += 1;
                    prev = snake.heading;
                }
            }
            expect(turns).toBeLessThanOrEqual(3);
        });
    });

    describe('emergency chaining and cooldowns', () => {
        it('emergency turns even when voluntary cooldown is high', () => {
            const state = playingState('sn-emerg-cd', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false
            });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
            const snake = state.snakes[1]!;
            snake.aiTurnCooldown = 99;

            const before = snake.heading;
            processSnakeAI(state);
            expect(snake.heading).not.toBe(before);
        });

        it('uses a shorter emergency cooldown at 30° than at 90°', () => {
            const make = (angle: number) => {
                const state = playingState(`sn-emerg-gap-${angle}`, {
                    difficulty: 'hard',
                    turnAngleDegrees: angle,
                    wrapBoard: false
                });
                placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
                const snake = state.snakes[1]!;
                processSnakeAI(state);
                return snake.aiTurnCooldown ?? 0;
            };

            const cd30 = make(30);
            const cd90 = make(90);
            expect(cd30).toBeLessThan(cd90);
            expect(cd30).toBe(
                Math.max(1, Math.ceil(getAiConfig('hard').minTicksBetweenTurns * 0.5 * (30 / 90)))
            );
            expect(cd90).toBe(
                Math.max(1, Math.ceil(getAiConfig('hard').minTicksBetweenTurns * 0.5 * (90 / 90)))
            );
        });

        it('chains emergency turns to accumulate ~90° at 30° hard', () => {
            const state = playingState('sn-chain', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false
            });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
            const snake = state.snakes[1]!;
            const before = snake.heading;

            for (let i = 0; i < 20; i++) {
                processSnakeAI(state);
            }

            const delta = Math.abs(headingDelta(before, snake.heading));
            expect(delta).toBeGreaterThanOrEqual((90 * Math.PI) / 180 - 1e-6);
        });

        it('does not oscillate while pivoting at 50° hard', () => {
            const state = playingState('sn-no-osc', {
                difficulty: 'hard',
                turnAngleDegrees: 50,
                wrapBoard: false
            });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
            const snake = state.snakes[1]!;
            const before = snake.heading;
            let sign = 0;
            let reversals = 0;

            for (let i = 0; i < 16; i++) {
                const prev = snake.heading;
                processSnakeAI(state);
                const step = headingDelta(prev, snake.heading);
                if (Math.abs(step) < 1e-9) continue;
                const s = Math.sign(step);
                if (sign !== 0 && s !== sign) reversals += 1;
                sign = s;
            }

            expect(reversals).toBe(0);
            expect(Math.abs(headingDelta(before, snake.heading))).toBeGreaterThanOrEqual(
                (50 * Math.PI) / 180 - 1e-9
            );
        });
    });

    describe('food vs survival', () => {
        it('escapes a wall even when food lies beyond it', () => {
            const state = playingState('sn-food-wall', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false
            });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
            // Food "through" the wall (outside) / aligned with lethal heading.
            state.foods = [{ id: 1, x: state.arenaWidth + 40, y: state.arenaHeight / 2, kind: 'apple' }];

            const snake = state.snakes[1]!;
            const before = snake.heading;
            processSnakeAI(state);
            expect(snake.heading).not.toBe(before);
        });

        it('eventually turns toward off-axis food when safe at 30°', () => {
            const state = playingState('sn-food-seek', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false,
                boardPreset: 'medium'
            });
            placeBot(state, 1, {
                x: state.arenaWidth / 2,
                y: state.arenaHeight / 2,
                heading: 0
            });
            state.foods = [
                { id: 1, x: state.arenaWidth / 2, y: state.arenaHeight / 2 - 200, kind: 'apple' }
            ];

            const snake = state.snakes[1]!;
            const before = snake.heading;
            let turned = false;
            for (let i = 0; i < 80; i++) {
                processSnakeAI(state);
                if (snake.heading !== before) {
                    turned = true;
                    break;
                }
            }
            expect(turned).toBe(true);
            // Prefer turning toward -y (food).
            expect(headingDelta(before, snake.heading)).toBeLessThan(0);
        });
    });

    describe('difficulty scaling', () => {
        it('hard escapes a wall-ahead fixture that needs a multi-turn arc', () => {
            const state = playingState('sn-hard-arc', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false
            });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
            const before = state.snakes[1]!.heading;
            processSnakeAI(state);
            expect(state.snakes[1]!.heading).not.toBe(before);
        });

        it('easy may turn more slowly but still starts an escape at 30°', () => {
            const state = playingState('sn-easy-arc', {
                difficulty: 'easy',
                turnAngleDegrees: 30,
                wrapBoard: false
            });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
            const snake = state.snakes[1]!;
            const before = snake.heading;
            for (let i = 0; i < 4; i++) {
                processSnakeAI(state);
                if (snake.heading !== before) break;
            }
            expect(snake.heading).not.toBe(before);
        });
    });

    describe('multi-agent / wrap / edge cases', () => {
        it('turns away from another snake body at 30° hard', () => {
            const players: Player[] = [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'hard' }
            ];
            const state = playingState('sn-other', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: true,
                players
            });

            placeBot(state, 1, { x: 200, y: 200, heading: 0 });
            // Opponent vertical body blocking +x.
            const other = state.snakes[0]!;
            other.alive = true;
            other.path = [
                { x: 260, y: 120 },
                { x: 260, y: 280 }
            ];
            other.length = 160;

            const before = state.snakes[1]!.heading;
            processSnakeAI(state);
            expect(state.snakes[1]!.heading).not.toBe(before);
        });

        it('hard turns away when food lies past another snake body', () => {
            const players: Player[] = [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'hard' }
            ];
            const state = playingState('sn-food-past-other', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: true,
                players
            });

            placeBot(state, 1, { x: 200, y: 200, heading: 0 });
            const other = state.snakes[0]!;
            other.alive = true;
            other.path = [
                { x: 250, y: 120 },
                { x: 250, y: 280 }
            ];
            other.length = 160;
            // Food beyond the blocking body — foodBias alone must not keep the bot straight.
            state.foods = [{ id: 1, x: 320, y: 200, kind: 'apple' }];

            const before = state.snakes[1]!.heading;
            processSnakeAI(state);
            expect(state.snakes[1]!.heading).not.toBe(before);
        });

        it.each([10, 30, 90] as const)(
            'hard turns away from a head-on opponent at %d°',
            angle => {
                const players: Player[] = [
                    {
                        slotIndex: 0,
                        name: 'BotA',
                        color: '#f00',
                        isAI: true,
                        difficulty: 'hard'
                    },
                    {
                        slotIndex: 1,
                        name: 'BotB',
                        color: '#0f0',
                        isAI: true,
                        difficulty: 'hard'
                    }
                ];
                const state = playingState(`sn-headon-${angle}`, {
                    difficulty: 'hard',
                    turnAngleDegrees: angle,
                    wrapBoard: false,
                    players
                });
                placeBot(state, 0, { x: 200, y: 200, heading: 0 });
                placeBot(state, 1, { x: 280, y: 200, heading: Math.PI });
                state.foods = [];

                const before0 = state.snakes[0]!.heading;
                const before1 = state.snakes[1]!.heading;
                const ticks = angle <= 10 ? 8 : 4;
                for (let t = 0; t < ticks; t++) {
                    processSnakeAI(state);
                }

                expect(state.snakes[0]!.heading).not.toBe(before0);
                expect(state.snakes[1]!.heading).not.toBe(before1);
            }
        );

        it('hard turns away when food sits between closing opponents', () => {
            const players: Player[] = [
                { slotIndex: 0, name: 'BotA', color: '#f00', isAI: true, difficulty: 'hard' },
                { slotIndex: 1, name: 'BotB', color: '#0f0', isAI: true, difficulty: 'hard' }
            ];
            const state = playingState('sn-food-between', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false,
                players
            });
            placeBot(state, 0, { x: 200, y: 200, heading: 0 });
            placeBot(state, 1, { x: 320, y: 200, heading: Math.PI });
            state.foods = [{ id: 1, x: 260, y: 200, kind: 'apple' }];

            const before0 = state.snakes[0]!.heading;
            const before1 = state.snakes[1]!.heading;
            for (let t = 0; t < 5; t++) {
                processSnakeAI(state);
            }
            // Food must not keep both bots locked on a collision course.
            expect(
                state.snakes[0]!.heading !== before0 || state.snakes[1]!.heading !== before1
            ).toBe(true);
        });

        it.each([30, 90] as const)(
            'hard AI snake-on-snake death rate stays bounded in the first 5s at %d°',
            angle => {
                const botCount = 4;
                const seeds = 40;
                const ticks = 100;
                let snakeDeaths = 0;
                let samples = 0;

                for (let s = 0; s < seeds; s++) {
                    const players: Player[] = Array.from({ length: botCount }, (_, i) => ({
                        slotIndex: i,
                        name: `Bot${i}`,
                        color: '#0f0',
                        isAI: true,
                        difficulty: 'hard' as const
                    }));
                    const state = createInitialState(
                        `ai-snake-rate-${angle}-${s}`,
                        players,
                        {
                            boardPreset: 'medium',
                            turnAngleDegrees: angle,
                            totalRounds: 1,
                            foodCount: 3
                        }
                    );
                    state.phase = 'playing';
                    state.countdownTicksRemaining = 0;

                    for (let t = 0; t < ticks; t++) {
                        reduceSnake(state, { type: 'tickFrame' });
                        if (state.phase !== 'playing') break;
                    }

                    for (const p of players) {
                        samples += 1;
                        if (state.deathInfo[p.slotIndex]?.cause === 'snake') snakeDeaths += 1;
                    }
                }

                expect(snakeDeaths / samples).toBeLessThan(0.35);
            },
            20_000
        );

        it('does not emergency-turn for walls when wrap is on', () => {
            const state = playingState('sn-wrap', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: true,
                boardPreset: 'medium'
            });
            placeBot(state, 1, { x: state.arenaWidth - 40, y: state.arenaHeight / 2, heading: 0 });
            const snake = state.snakes[1]!;
            const before = snake.heading;
            processSnakeAI(state);
            // Near edge with wrap + clear bodies: should stay straight (no wall danger).
            expect(snake.heading).toBe(before);
        });

        it('skips dead AI and non-AI seats', () => {
            const players: Player[] = [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'DeadBot', color: '#0f0', isAI: true, difficulty: 'hard' },
                { slotIndex: 2, name: 'LiveBot', color: '#00f', isAI: true, difficulty: 'hard' }
            ];
            const state = playingState('sn-skip', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false,
                players
            });

            placeBot(state, 0, { x: state.arenaWidth - 50, y: 100, heading: 0 });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: 200, heading: 0 });
            state.snakes[1]!.alive = false;
            placeBot(state, 2, { x: state.arenaWidth - 50, y: 300, heading: 0 });

            const h0 = state.snakes[0]!.heading;
            const h1 = state.snakes[1]!.heading;
            const h2 = state.snakes[2]!.heading;
            processSnakeAI(state);

            expect(state.snakes[0]!.heading).toBe(h0);
            expect(state.snakes[1]!.heading).toBe(h1);
            expect(state.snakes[2]!.heading).not.toBe(h2);
        });

        it('does not change headings when phase is not playing', () => {
            const state = playingState('sn-phase', {
                difficulty: 'hard',
                turnAngleDegrees: 30,
                wrapBoard: false
            });
            placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
            state.phase = 'countdown';
            const before = state.snakes[1]!.heading;
            processSnakeAI(state);
            expect(state.snakes[1]!.heading).toBe(before);
        });
    });

    describe('angle regression matrix', () => {
        it.each([10, 20, 30, 40, 50, 60, 90] as const)(
            'hard starts an escape within one tick at %d°',
            (angle) => {
                const state = playingState(`sn-matrix-${angle}`, {
                    difficulty: 'hard',
                    turnAngleDegrees: angle,
                    wrapBoard: false
                });
                expect(state.gameplaySettings.turnAngleDegrees).toBe(angle);
                placeBot(state, 1, { x: state.arenaWidth - 50, y: state.arenaHeight / 2, heading: 0 });
                const before = state.snakes[1]!.heading;
                processSnakeAI(state);
                expect(state.snakes[1]!.heading).not.toBe(before);
            }
        );
    });

    describe('self-collision regressions', () => {
        it('hard does not U-turn into itself on the food-behind spawn seed', () => {
            // Deterministic repro: food behind + hard 2-turn plans used to false-lethal
            // scoreStraight, bypass emergCd, and sticky-commit a second 90° into the body.
            const players: Player[] = Array.from({ length: 4 }, (_, i) => ({
                slotIndex: i,
                name: `Bot${i}`,
                color: '#0f0',
                isAI: true,
                difficulty: 'hard' as const
            }));
            const state = createInitialState('probe2-hard-90-1', players, {
                boardPreset: 'medium',
                turnAngleDegrees: 90,
                totalRounds: 1,
                foodCount: 3
            });
            state.phase = 'playing';
            state.countdownTicksRemaining = 0;

            for (let t = 0; t < 40; t++) {
                reduceSnake(state, { type: 'tickFrame' });
            }

            expect(state.deathInfo[1]?.cause).not.toBe('self');
            expect(state.snakes[1]?.alive || state.deathInfo[1]?.cause === 'snake').toBe(true);
        });

        it.each(['medium', 'hard'] as const)(
            '%s AI self-death rate stays low in the first 5s at 90°',
            (difficulty) => {
                const botCount = 4;
                const seeds = 40;
                const ticks = 100;
                let self = 0;
                let samples = 0;

                for (let s = 0; s < seeds; s++) {
                    const players: Player[] = Array.from({ length: botCount }, (_, i) => ({
                        slotIndex: i,
                        name: `Bot${i}`,
                        color: '#0f0',
                        isAI: true,
                        difficulty
                    }));
                    const state = createInitialState(`ai-self-rate-${difficulty}-${s}`, players, {
                        boardPreset: 'medium',
                        turnAngleDegrees: 90,
                        totalRounds: 1,
                        foodCount: 3
                    });
                    state.phase = 'playing';
                    state.countdownTicksRemaining = 0;

                    for (let t = 0; t < ticks; t++) {
                        reduceSnake(state, { type: 'tickFrame' });
                        if (state.phase !== 'playing') break;
                    }

                    for (const p of players) {
                        samples += 1;
                        if (state.deathInfo[p.slotIndex]?.cause === 'self') self += 1;
                    }
                }

                expect(self / samples).toBeLessThan(0.08);
            },
            // 40 seeds × 100 ticks is ~1s locally but can exceed vitest's 5s default on CF Pages.
            20_000
        );

        it('does not sticky-commit a second 90° turn into own body while on emergCd', () => {
            const state = playingState('sn-no-uturn', {
                difficulty: 'hard',
                turnAngleDegrees: 90,
                wrapBoard: true
            });
            const snake = state.snakes[1]!;
            // Just after a right-angle corner; another +90° reverses into the neck/body.
            snake.heading = -Math.PI / 2;
            snake.length = 40;
            snake.path = [
                { x: 200, y: 198 },
                { x: 200, y: 200 },
                { x: 230, y: 200 }
            ];
            snake.aiCommitDir = 1;
            snake.aiTurnCooldown = 3;
            // Food behind (+x) so preference still favors continuing the commit.
            state.foods = [{ id: 1, x: 320, y: 198, kind: 'apple' }];

            const before = snake.heading;
            processSnakeAI(state);
            expect(snake.heading).toBe(before);
        });

        it.each([60, 70, 80] as const)(
            'hard does not chain same-dir turns into a self hit at %d°',
            angle => {
                const state = playingState(`sn-no-chain-self-${angle}`, {
                    difficulty: 'hard',
                    turnAngleDegrees: angle,
                    wrapBoard: true
                });
                const snake = state.snakes[1]!;
                // After one same-dir turn at a corner, another would curl into the body.
                snake.heading = -Math.PI / 2;
                snake.length = 50;
                snake.path = [
                    { x: 200, y: 195 },
                    { x: 200, y: 200 },
                    { x: 200 + 35, y: 200 }
                ];
                snake.aiRecentTurnDir = 1;
                snake.aiCommitSteps = 1;
                snake.aiCommitDir = 1;
                snake.aiTurnCooldown = 0;
                state.foods = [{ id: 1, x: 320, y: 195, kind: 'apple' }];

                const before = snake.heading;
                processSnakeAI(state);
                // Either hold, or turn the opposite way — never another +angle into the neck.
                const step = headingDelta(before, snake.heading);
                expect(step).toBeLessThanOrEqual(1e-9);
            }
        );

        it.each([60, 70] as const)(
            'hard refuses a spaced same-dir turn before traveling clear of the neck at %d°',
            angle => {
                const state = playingState(`sn-spaced-same-dir-${angle}`, {
                    difficulty: 'hard',
                    turnAngleDegrees: angle,
                    wrapBoard: true
                });
                const snake = state.snakes[1]!;
                snake.heading = -Math.PI / 2;
                snake.length = 55;
                snake.path = [
                    { x: 200, y: 190 },
                    { x: 200, y: 200 },
                    { x: 235, y: 200 }
                ];
                // Prior right turn, then a few idle ticks — not enough to forget the chain.
                snake.aiRecentTurnDir = 1;
                snake.aiCommitSteps = 1;
                snake.aiStraightSinceTurn = 2;
                snake.aiTurnCooldown = 0;
                state.foods = [{ id: 1, x: 340, y: 185, kind: 'apple' }];

                const before = snake.heading;
                processSnakeAI(state);
                expect(headingDelta(before, snake.heading)).toBeLessThanOrEqual(1e-9);
            }
        );

        it.each([60, 70] as const)(
            'hard AI self-death rate stays low in the first 5s at %d°',
            angle => {
                const botCount = 4;
                const seeds = 40;
                const ticks = 100;
                let self = 0;
                let samples = 0;

                for (let s = 0; s < seeds; s++) {
                    const players: Player[] = Array.from({ length: botCount }, (_, i) => ({
                        slotIndex: i,
                        name: `Bot${i}`,
                        color: '#0f0',
                        isAI: true,
                        difficulty: 'hard' as const
                    }));
                    const state = createInitialState(`ai-self-rate-${angle}-${s}`, players, {
                        boardPreset: 'medium',
                        turnAngleDegrees: angle,
                        totalRounds: 1,
                        foodCount: 3
                    });
                    state.phase = 'playing';
                    state.countdownTicksRemaining = 0;

                    for (let t = 0; t < ticks; t++) {
                        reduceSnake(state, { type: 'tickFrame' });
                        if (state.phase !== 'playing') break;
                    }

                    for (const p of players) {
                        samples += 1;
                        if (state.deathInfo[p.slotIndex]?.cause === 'self') self += 1;
                    }
                }

                expect(self / samples).toBeLessThan(0.05);
            },
            20_000
        );
    });

    describe('wrap-aware food targeting', () => {
        it('nearestFood prefers toroidal neighbor over far Euclidean food', () => {
            const state = playingState('sn-wrap-food', {
                wrapBoard: true,
                boardPreset: 'small'
            });
            const w = state.gameplaySettings.arenaWidth;
            const h = state.gameplaySettings.arenaHeight;
            placeBot(state, 1, { x: 10, y: h / 2, heading: 0 });
            // Far in Euclidean space, near via wrap
            state.foods = [
                { id: 1, x: w / 2, y: h / 2, kind: 'apple' },
                { id: 2, x: w - 5, y: h / 2, kind: 'apple' }
            ];
            const nearest = nearestFood(state, state.snakes[1]!.path[0]!);
            expect(nearest?.id).toBe(2);
        });
    });

    describe('no-progress stalemate / hunger', () => {
        it('resolves a two-AI no-food stalemate via tickFrames within the limit', () => {
            const players: Player[] = [
                { slotIndex: 0, name: 'Bolt', color: '#0f0', isAI: true, difficulty: 'hard' },
                { slotIndex: 1, name: 'Phantom', color: '#0ff', isAI: true, difficulty: 'medium' }
            ];
            const state = createInitialState('sn-ai-stalemate', players, {
                boardPreset: 'medium',
                wrapBoard: false,
                totalRounds: 1,
                foodCount: 0,
                turnAngleDegrees: 90
            });
            state.phase = 'playing';
            state.countdownTicksRemaining = 0;
            state.foods = [];
            state.snakes[0]!.length = 40;
            state.snakes[1]!.length = 24;
            // Jump just under the limit so one more tickFrame triggers resolution.
            const limit =
                SNAKE_CONSTANTS.STALEMATE_NO_PROGRESS_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
            state.lastProgressTick = 0;
            state.tick = limit - 1;

            reduceSnake(state, { type: 'tickFrame' });

            // totalRounds: 1 → stalemate finishes the match (not interstitial).
            expect(state.phase).toBe('finished');
            expect(state.roundWinnerId).toBe(0);
            expect(state.matchWinnerIds).toEqual([0]);
        });

        it('hunger config restores food pull when other snakes are nearby', () => {
            const state = playingState('sn-hunger-score', {
                difficulty: 'hard',
                turnAngleDegrees: 90,
                wrapBoard: false,
                boardPreset: 'medium'
            });
            placeBot(state, 0, { x: 400, y: 450, heading: 0, length: 30 });
            placeBot(state, 1, { x: 400, y: 468, heading: 0, length: 30 });
            state.players[0]!.isAI = true;
            state.players[0]!.difficulty = 'hard';
            // Food behind (need a left/right turn toward -x / -y).
            state.foods = [{ id: 1, x: 200, y: 300, kind: 'apple' }];

            const snake = state.snakes[1]!;
            const food = state.foods[0]!;
            const turnRad = Math.PI / 2;
            const calm = getAiConfig('hard');
            const hungry = adjustConfigForHunger(calm, 1);

            const calmLeft = scoreCommittedTurn(state, snake, -1, turnRad, calm, food, 1, 1);
            const calmStraight = scoreCommittedTurn(state, snake, 0, turnRad, calm, food, 1, 1);
            const hungryLeft = scoreCommittedTurn(state, snake, -1, turnRad, hungry, food, 1, 1);
            const hungryStraight = scoreCommittedTurn(state, snake, 0, turnRad, hungry, food, 1, 1);

            // Hunger should improve food-aligned turn relative to straight vs calm scoring.
            const calmGap = calmLeft.total - calmStraight.total;
            const hungryGap = hungryLeft.total - hungryStraight.total;
            expect(hungryGap).toBeGreaterThan(calmGap);
        });
    });
});
