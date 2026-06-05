import { describe, it, expect, vi } from 'vitest';
import { DM_NARRATIVE_MAX_TOKENS } from '@dnd/game-core/turn/sessionConstants';
import { WorkersAIProvider } from './WorkersAIProvider';
import { WORKERS_AI_AUTH_EXPIRED_MESSAGE } from './workersAiErrors';
import type { NarrativeRequest } from './types';

describe('WorkersAIProvider', () => {
    it('requests enough max_tokens for DM narrative (Workers AI default is 256)', async () => {
        const run = vi.fn().mockResolvedValue(
            new ReadableStream({
                start(controller) {
                    controller.enqueue(new TextEncoder().encode('data: {"response":"ok"}\n'));
                    controller.close();
                }
            })
        );
        const provider = new WorkersAIProvider({ run } as unknown as Ai, {
            WORKERS_AI_NARRATIVE_MAX_TOKENS: String(DM_NARRATIVE_MAX_TOKENS)
        });
        const req: NarrativeRequest = {
            system: 'sys',
            rules: [],
            lore: [],
            history: [],
            userBatch: [{ id: '1', t: 0, authorSlot: 1, kind: 'speech', text: 'hi' }],
            sheets: {
                '1': {
                    id: 's1',
                    ownerSlot: 1,
                    name: 'Aldric',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 12,
                    abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            }
        };

        const chunks: string[] = [];
        for await (const chunk of provider.streamNarrative(req)) {
            if (chunk.type === 'text') chunks.push(String(chunk.data));
        }

        expect(run).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                max_tokens: DM_NARRATIVE_MAX_TOKENS,
                stream: true,
                repetition_penalty: 1.12
            })
        );
        expect(chunks.join('')).toBe('ok');
    });

    it('honors WORKERS_AI_NARRATIVE_MAX_TOKENS from env', async () => {
        const run = vi.fn().mockResolvedValue(
            new ReadableStream({
                start(controller) {
                    controller.close();
                }
            })
        );
        const provider = new WorkersAIProvider({ run } as unknown as Ai, {
            WORKERS_AI_NARRATIVE_MAX_TOKENS: '512'
        });
        const req: NarrativeRequest = {
            system: 'sys',
            rules: [],
            lore: [],
            history: [],
            userBatch: [{ id: '1', t: 0, authorSlot: 1, kind: 'speech', text: 'hi' }],
            sheets: {
                '1': {
                    id: 's1',
                    ownerSlot: 1,
                    name: 'Aldric',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 12,
                    abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            }
        };
        for await (const _ of provider.streamNarrative(req)) {
            /* drain */
        }
        expect(run).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ max_tokens: 512 }));
    });

    it('maps Workers AI auth expiry (1031) to a local-dev recovery message', async () => {
        const run = vi.fn().mockRejectedValue(new Error('error code: 1031'));
        const provider = new WorkersAIProvider({ run } as unknown as Ai);
        const req: NarrativeRequest = {
            system: 'sys',
            rules: [],
            lore: [],
            history: [],
            userBatch: [{ id: '1', t: 0, authorSlot: 1, kind: 'speech', text: 'hi' }],
            sheets: {}
        };

        await expect(async () => {
            for await (const _ of provider.streamNarrative(req)) {
                /* drain */
            }
        }).rejects.toThrow(WORKERS_AI_AUTH_EXPIRED_MESSAGE);
    });
});
