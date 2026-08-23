import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';

export type TeacherPhase = 'idle' | 'queued' | 'streaming' | 'error';

export interface SessionCallbacks {
    onGameUpdate: (game: MasteryQuestGameRecord) => void;
    onTeacherToken: (token: string, slotIndex: number | null, broadcast: boolean) => void;
    onTeacherStart: (slotIndex: number | null, broadcast: boolean, messageId: string) => void;
    onTeacherEnd: (slotIndex: number | null, broadcast: boolean, messageId: string) => void;
    onSubSkillMastered: (slotIndex: number, subSkillId: string, subSkillName: string) => void;
    onStudentMastered: (slotIndex: number, rank: number, studentName: string) => void;
    onConceptImage: (slotIndex: number, imageUrl: string, messageId: string) => void;
    onError: (message: string) => void;
}

export class MasteryQuestSessionClient {
    private ws: WebSocket | null = null;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private gameId: string;
    private slotIndex: number;
    private claimId: string;
    private sessionWorkerUrl: string;
    private callbacks: SessionCallbacks;
    private destroyed = false;
    /** Exponential backoff after close/error; reset on successful open. */
    private reconnectAttempt = 0;

    constructor(opts: {
        gameId: string;
        slotIndex: number;
        claimId: string;
        sessionWorkerUrl: string;
        callbacks: SessionCallbacks;
    }) {
        this.gameId = opts.gameId;
        this.slotIndex = opts.slotIndex;
        this.claimId = opts.claimId;
        this.sessionWorkerUrl = opts.sessionWorkerUrl;
        this.callbacks = opts.callbacks;
        this.connect();
    }

    private connect(): void {
        if (this.destroyed) return;
        const wsUrl = this.sessionWorkerUrl.replace(/^https?:\/\//, p => (p === 'https://' ? 'wss://' : 'ws://'));
        const url = `${wsUrl}/websocket?gameId=${encodeURIComponent(this.gameId)}`;
        this.ws = new WebSocket(url);

        this.ws.onopen = () => {
            this.reconnectAttempt = 0;
            this.ws!.send(
                JSON.stringify({
                    type: 'subscribe',
                    gameId: this.gameId,
                    slotIndex: this.slotIndex,
                    claimId: this.claimId
                })
            );
        };

        this.ws.onmessage = evt => {
            try {
                const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
                this.handleMessage(msg);
            } catch {
                // ignore parse errors
            }
        };

        this.ws.onclose = () => {
            if (this.destroyed) return;
            // Cap backoff so abandoned tabs do not hammer the session worker every 3s.
            const delayMs = Math.min(30_000, 1000 * 2 ** this.reconnectAttempt);
            this.reconnectAttempt += 1;
            this.reconnectTimer = setTimeout(() => this.connect(), delayMs);
        };

        this.ws.onerror = () => {
            this.ws?.close();
        };
    }

    private handleMessage(msg: Record<string, unknown>): void {
        const type = msg.type as string;
        switch (type) {
            case 'subscribed':
            case 'gameUpdate': {
                const game = (msg.gameState ?? msg.game) as MasteryQuestGameRecord | undefined;
                if (game) this.callbacks.onGameUpdate(game);
                break;
            }
            case 'teacherStart':
                this.callbacks.onTeacherStart(
                    (msg.slotIndex as number | null) ?? null,
                    (msg.broadcast as boolean) ?? false,
                    (msg.messageId as string) ?? ''
                );
                break;
            case 'teacherToken':
                this.callbacks.onTeacherToken(
                    msg.token as string,
                    (msg.slotIndex as number | null) ?? null,
                    (msg.broadcast as boolean) ?? false
                );
                break;
            case 'teacherEnd':
                this.callbacks.onTeacherEnd(
                    (msg.slotIndex as number | null) ?? null,
                    (msg.broadcast as boolean) ?? false,
                    msg.messageId as string
                );
                break;
            case 'subSkillMastered':
                this.callbacks.onSubSkillMastered(
                    msg.slotIndex as number,
                    msg.subSkillId as string,
                    msg.subSkillName as string
                );
                break;
            case 'studentMastered':
                this.callbacks.onStudentMastered(
                    msg.slotIndex as number,
                    msg.rank as number,
                    msg.studentName as string
                );
                break;
            case 'conceptImage':
                this.callbacks.onConceptImage(msg.slotIndex as number, msg.imageUrl as string, msg.messageId as string);
                break;
            case 'teacherError':
            case 'error':
                this.callbacks.onError((msg.message as string) ?? 'Unknown error');
                break;
        }
    }

    sendAnswer(text: string): void {
        this.send({ type: 'answer', text });
    }

    sendQuestion(text: string): void {
        this.send({ type: 'question', text });
    }

    private send(data: unknown): void {
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(data));
        }
    }

    destroy(): void {
        this.destroyed = true;
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.ws?.close();
    }
}
