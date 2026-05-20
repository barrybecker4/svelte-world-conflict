import type { DndGameState } from '../types';
import { CHAT_TAIL_MAX } from '../constants';

export function appendChatMessage(state: DndGameState, msg: DndGameState['chatTail'][0]): void {
    state.chatTail = [...state.chatTail, msg].slice(-CHAT_TAIL_MAX);
}
