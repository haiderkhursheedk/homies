import { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import type { ChatMessage } from "../hooks/useWorkspace";
import { useFloatingDrag } from "../hooks/useFloatingDrag";

interface CompactChatProps {
    messages: ChatMessage[];
    sessionOutput: string[];
    inputText: string;
    setInputText: (value: string) => void;
    sendMessage: () => Promise<void>;
}

export function CompactChat({
    messages,
    sessionOutput,
    inputText,
    setInputText,
    sendMessage,
}: CompactChatProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const { dragStyle, onPointerDown } = useFloatingDrag();
    const liveMessages = useMemo(() => sessionOutput.flatMap((line): Array<{
        role: "user" | "assistant";
        content: string;
    }> => line.startsWith("[You]: ")
        ? [{ role: "user", content: line.slice(7) }]
        : line.startsWith("[Out]: ")
            ? [{ role: "assistant", content: line.slice(7) }]
            : []), [sessionOutput]);
    const visible = [...messages.map(({ role, content }) => ({ role, content })), ...liveMessages]
        .filter((item) => item.content.trim());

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
                            <span>{message.role === "user" ? "[You]" : "[Farza]"}: </span>
                            <span>{message.content}</span>
                        </div>
                    ))}
            </div>
        </section>
    );
}
