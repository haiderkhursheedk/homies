import { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import type { ChatMessage } from "../hooks/useWorkspace";
import type { AgentChatMessage } from "../hooks/useAgentSession";
import { useFloatingDrag } from "../hooks/useFloatingDrag";

type CompactDisplayMessage = {
    role: "user" | "assistant";
    content: string;
};

interface CompactChatProps {
    messages: ChatMessage[];
    liveMessages: AgentChatMessage[];
    inputText: string;
    setInputText: (value: string) => void;
    sendMessage: () => Promise<void>;
}

export function CompactChat({
    messages,
    liveMessages,
    inputText,
    setInputText,
    sendMessage,
}: CompactChatProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const { dragStyle, onPointerDown } = useFloatingDrag();
    const visible = useMemo(() => {
        const storedMessages: CompactDisplayMessage[] = messages.map(({ role, content }) => ({ role, content }));
        const merged = [...storedMessages, ...liveMessages];
        const seen = new Set<string>();
        const uniqueMessages = merged.filter((item) => {
            if (!item.content.trim()) return false;
            const key = `${item.role}:${item.content}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });

        return uniqueMessages.slice(-20);
    }, [messages, liveMessages]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [visible.length, visible[visible.length - 1]?.content]);

    if (isCollapsed) {
        return (
            <button
                className="floating-control-toggle compact-chat-toggle"
                onClick={() => setIsCollapsed(false)}
                aria-label="Show quick chat"
                title="Show quick chat"
            >
                <MessageCircle size={16} aria-hidden="true" />
            </button>
        );
    }

    return (
        <section className="compact-chat" style={dragStyle} aria-label="Quick chat">
            <div className="compact-chat-header" onPointerDown={onPointerDown} onMouseDown={onPointerDown}>
                <button
                    className="compact-chat-collapse"
                    onClick={() => setIsCollapsed(true)}
                    onPointerDown={(event) => event.stopPropagation()}
                    onMouseDown={(event) => event.stopPropagation()}
                    aria-label="Hide quick chat"
                    title="Hide quick chat"
                >
                    <X size={13} aria-hidden="true" />
                </button>
            </div>
            <form className="compact-chat-input" onSubmit={(event) => { event.preventDefault(); void sendMessage(); }}>
                <input value={inputText} onChange={(event) => setInputText(event.target.value)} placeholder="Reply..." aria-label="Chat message" />
                <button type="submit" aria-label="Send message" disabled={!inputText.trim()}>
                    <Send size={12} aria-hidden="true" />
                </button>
            </form>
            <div className="compact-chat-messages" ref={scrollRef}>
                {visible.length === 0
                    ? <div className="compact-chat-empty">Say hi, or ask me what&apos;s next.</div>
                    : visible.map((message, index) => (
                        <div
                            className={`compact-chat-bubble ${message.role}`}
                            key={`${message.role}-${index}-${message.content.slice(0, 10)}`}
                        >
                            <span className="compact-chat-user-prefix">
                                [{message.role === "user" ? "User" : "Farza"}]:{" "}
                            </span>
                            <span>&quot;{message.content}&quot;</span>
                        </div>
                    ))}
            </div>
        </section>
    );
}
