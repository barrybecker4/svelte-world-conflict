export interface PartyGroup {
    id: string;
    memberSlots: number[];
    threadId: string;
    visibleThreadIds: string[];
}

export interface PartyLayout {
    groups: PartyGroup[];
}
