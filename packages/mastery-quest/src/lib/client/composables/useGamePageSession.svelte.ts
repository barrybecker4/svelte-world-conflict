import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';
import { MasteryQuestSessionClient } from './useMasteryQuestSession';

export type GameUiPhase = 'loading' | 'lobby' | 'playing' | 'completed' | 'error';

interface StreamingMessage {
    id: string;
    content: string;
    broadcast: boolean;
    targetSlot: number | null;
    complete: boolean;
    imageUrl?: string;
}

export function createGamePageSession(opts: {
    gameId: string;
    slotIndex: number;
    claimId: string;
    sessionWorkerUrl: string;
}) {
    let phase = $state<GameUiPhase>('loading');
    let game = $state<MasteryQuestGameRecord | null>(null);
    let streamingMsg = $state<StreamingMessage | null>(null);
    let broadcastStreamingMsg = $state<StreamingMessage | null>(null);
    let error = $state<string | null>(null);
    let celebratingSubSkill = $state<string | null>(null);
    let celebratingMastered = $state(false);
    let latestConceptImageUrl = $state<string | null>(null);

    const sessionClient = new MasteryQuestSessionClient({
        ...opts,
        callbacks: {
            onGameUpdate(g) {
                game = g;
                if (g.status === 'ACTIVE') phase = 'playing';
                else if (g.status === 'PENDING') phase = 'lobby';
                else if (g.status === 'COMPLETED') phase = 'completed';
                const pending = g.mq.pendingImagesBySlot[String(opts.slotIndex)];
                if (pending?.url) latestConceptImageUrl = pending.url;
            },
            onTeacherStart(slotIndex, broadcast) {
                const msg: StreamingMessage = {
                    id: crypto.randomUUID(),
                    content: '',
                    broadcast,
                    targetSlot: slotIndex,
                    complete: false
                };
                if (broadcast) broadcastStreamingMsg = msg;
                else streamingMsg = msg;
            },
            onTeacherToken(token, slotIndex, broadcast) {
                if (broadcast && broadcastStreamingMsg) {
                    broadcastStreamingMsg = {
                        ...broadcastStreamingMsg,
                        content: broadcastStreamingMsg.content + token
                    };
                } else if (!broadcast && streamingMsg) {
                    streamingMsg = { ...streamingMsg, content: streamingMsg.content + token };
                }
            },
            onTeacherEnd(_slotIndex, broadcast, _messageId) {
                if (broadcast && broadcastStreamingMsg) {
                    broadcastStreamingMsg = { ...broadcastStreamingMsg, complete: true };
                    setTimeout(() => {
                        broadcastStreamingMsg = null;
                    }, 500);
                } else if (!broadcast && streamingMsg) {
                    streamingMsg = { ...streamingMsg, complete: true };
                    setTimeout(() => {
                        streamingMsg = null;
                    }, 500);
                }
            },
            onSubSkillMastered(_slotIndex, subSkillId, _name) {
                celebratingSubSkill = subSkillId;
                setTimeout(() => {
                    celebratingSubSkill = null;
                }, 3000);
            },
            onStudentMastered(_slotIndex, _rank, _name) {
                if (_slotIndex === opts.slotIndex) {
                    celebratingMastered = true;
                }
            },
            onConceptImage(_slotIndex, imageUrl, messageId) {
                latestConceptImageUrl = imageUrl;
                if (streamingMsg?.id === messageId) {
                    streamingMsg = { ...streamingMsg, imageUrl };
                }
            },
            onError(message) {
                error = message;
                setTimeout(() => {
                    error = null;
                }, 5000);
            }
        }
    });

    function sendAnswer(text: string) {
        sessionClient.sendAnswer(text);
    }

    function sendQuestion(text: string) {
        sessionClient.sendQuestion(text);
    }

    function raiseHand() {
        sessionClient.sendHelpRequest();
    }

    function destroy() {
        sessionClient.destroy();
    }

    return {
        get phase() {
            return phase;
        },
        get game() {
            return game;
        },
        get streamingMsg() {
            return streamingMsg;
        },
        get broadcastStreamingMsg() {
            return broadcastStreamingMsg;
        },
        get error() {
            return error;
        },
        get celebratingSubSkill() {
            return celebratingSubSkill;
        },
        get celebratingMastered() {
            return celebratingMastered;
        },
        get latestConceptImageUrl() {
            return latestConceptImageUrl;
        },
        sendAnswer,
        sendQuestion,
        raiseHand,
        destroy
    };
}
