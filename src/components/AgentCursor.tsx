import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";

interface AgentCursorState {
  x: number;
  y: number;
  visible: boolean;
  label?: string;
}

export function AgentCursor() {
  const [cursor, setCursor] = useState<AgentCursorState>({
    x: 0,
    y: 0,
    visible: false,
  });

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<AgentCursorState>("agent_cursor", (event) => {
      setCursor(event.payload);
    }).then((dispose) => {
      unlisten = dispose;
    });
    return () => unlisten?.();
  }, []);

  if (!cursor.visible) return null;

  return (
    <div
      className="agent-cursor"
      style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
      aria-hidden="true"
    >
      <span className="agent-cursor-arrow" />
      {cursor.label && <span className="agent-cursor-label">{cursor.label}</span>}
    </div>
  );
}
