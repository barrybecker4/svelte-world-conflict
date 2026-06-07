import type { OocIntent } from './oocIntent';
import type { MovementIntent } from '../turn/plan/playerBeatPlan';

export type ChatAuthor = number | 'DM';

export type ChatKind = 'speech' | 'action' | 'ooc' | 'system';

export interface ChatMessage {
    id: string;
    t: number;
    authorSlot: ChatAuthor;
    kind: ChatKind;
    text: string;
    /** Chat/DM thread when the message was sent (party group visibility). */
    threadId?: string;
    /** Structured map travel from the exploration UI (merged into beat plan when LLM omits movement). */
    movementIntent?: MovementIntent;
    /** Structured OOC intent (e.g. WWIK knowledge check). */
    oocIntent?: OocIntent;
    /** Narrative LLM id for DM system messages (shown in the log). */
    model?: string;
    streaming?: boolean;
    /** Split-party routing only — drives a DM turn, never shown in the chat log. */
    internal?: boolean;
}
