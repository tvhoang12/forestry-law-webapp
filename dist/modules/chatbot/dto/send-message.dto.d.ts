export declare class ChatHistoryItemDto {
    role: string;
    content: string;
}
export declare class SendMessageDto {
    message: string;
    sessionId?: string;
    history?: ChatHistoryItemDto[];
}
