import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import { fixTokenSpacing } from '@mastery-quest/game-core';
import { MasteryQuestSessionClient } from './useMasteryQuestSession';
import { visibleChatForSlot } from '@mastery-quest/game-core/visibility';

export type GameUiPhase = 'loading' | 'lobby' | 'playing' | 'completed' | 'error';

interface StreamingMessage {
    id: string;
    content: string;
    broadcast: boolean;
    targetSlot: number | null;
    complete: boolean;
    imageUrl?: string;
}

function historyHasMessage(game: MasteryQuestGameRecord, slotIndex: number, messageId: string): boolean {
    if (game.mq.broadcastMessages.some(m => m.id === messageId)) return true;
    const visible = visibleChatForSlot(game, slotIndex);
    return visible.some(m => m.id === messageId);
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
                // PENDING = host waiting for students; no Start-now lobby — show classroom UI.
                if (g.status === 'ACTIVE' || g.status === 'PENDING') phase = 'playing';
                else if (g.status === 'COMPLETED') phase = 'completed';
                const pending = g.mq.pendingImagesBySlot[String(opts.slotIndex)];
                if (pending?.url) latestConceptImageUrl = pending.url;

                const myState = g.mq.studentStates[String(opts.slotIndex)];
                if (myState?.masteredAt && !celebratingMastered) {
                    celebratingMastered = true;
                }

                // Drop stream overlays once committed history has the message.
                // Also drop *completed* overlays when history already has any message of
                // that kind — after a race, stream ids can diverge from persisted ids and
                // orphaned overlays would show as duplicate "To everyone" / "To you" rows.
                if (
                    streamingMsg?.id &&
                    (historyHasMessage(g, opts.slotIndex, streamingMsg.id) ||
                        (streamingMsg.complete &&
                            visibleChatForSlot(g, opts.slotIndex).some(
                                m => m.role === 'teacher' && !m.broadcast
                            )))
                ) {
                    streamingMsg = null;
                }
                if (
                    broadcastStreamingMsg?.id &&
                    (historyHasMessage(g, opts.slotIndex, broadcastStreamingMsg.id) ||
                        (broadcastStreamingMsg.complete && g.mq.broadcastMessages.length > 0))
                ) {
                    broadcastStreamingMsg = null;
                }
            },
            onTeacherStart(slotIndex, broadcast, messageId) {
                // Ignore a second opening stream if committed history already has one.
                if (game) {
                    if (broadcast && game.mq.broadcastMessages.length > 0) return;
                    if (
                        !broadcast &&
                        visibleChatForSlot(game, opts.slotIndex).some(m => m.role === 'teacher' && !m.broadcast)
                    ) {
                        return;
                    }
                }
                const msg: StreamingMessage = {
                    id: messageId || crypto.randomUUID(),
                    content: '',
                    broadcast,
                    targetSlot: slotIndex,
                    complete: false
                };
                if (broadcast) broadcastStreamingMsg = msg;
                else streamingMsg = msg;
            },
            onTeacherToken(token, _slotIndex, broadcast) {
                if (broadcast && broadcastStreamingMsg) {
                    broadcastStreamingMsg = {
                        ...broadcastStreamingMsg,
                        content: fixTokenSpacing(broadcastStreamingMsg.content + token)
                    };
                } else if (!broadcast && streamingMsg) {
                    streamingMsg = {
                        ...streamingMsg,
                        content: fixTokenSpacing(streamingMsg.content + token)
                    };
                }
            },
            onTeacherEnd(_slotIndex, broadcast, messageId) {
                if (broadcast && broadcastStreamingMsg) {
                    broadcastStreamingMsg = {
                        ...broadcastStreamingMsg,
                        id: messageId || broadcastStreamingMsg.id,
                        complete: true
                    };
                } else if (!broadcast && streamingMsg) {
                    streamingMsg = {
                        ...streamingMsg,
                        id: messageId || streamingMsg.id,
                        complete: true
                    };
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
                if (phase === 'loading') phase = 'error';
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
        destroy
    };
}
