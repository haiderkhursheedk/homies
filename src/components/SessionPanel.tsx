import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { RefreshCcw, Copy, Volume2, VolumeX } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { ThemeName } from "../hooks/useAppConfig";
import type { CharacterName, ProviderStatus } from "../types/agent";
import { useWorkspace } from "../hooks/useWorkspace";
import { WorkspaceTabs, type WorkspaceTab } from "./WorkspaceTabs";
import { useFloatingDrag } from "../hooks/useFloatingDrag";

interface SessionPanelProps {
  characterName: CharacterName;
  activeProviderName: string;
  providers: ProviderStatus[];
  theme: ThemeName;
  sessionOutput: string[];
  setSessionOutput: Dispatch<SetStateAction<string[]>>;
  isSessionActive: boolean;
  startSession: (binaryPath: string) => Promise<void>;
  handleInstall: (binary: string, name: string) => Promise<void>;
  inputText: string;
  setInputText: Dispatch<SetStateAction<string>>;
  sendMessage: () => Promise<void>;
  isVoiceEnabled: boolean;
  setIsVoiceEnabled: Dispatch<SetStateAction<boolean>>;
  voiceEngine?: "local" | "browser";
  setVoiceEngine?: (engine: "local" | "browser") => void;
  localVoice?: string;
  setLocalVoice?: (voice: string) => void;
  stopSpeaking?: () => void;
  isWakeListening?: boolean;
  toggleWakeListening?: () => void;
  isPopoverOpen: boolean;
}

export function SessionPanel({
  characterName,
  activeProviderName,
  providers,
  theme,
  sessionOutput,
  setSessionOutput,
  isSessionActive,
  startSession,
  handleInstall,
  inputText,
  setInputText,
  sendMessage,
  isVoiceEnabled,
  setIsVoiceEnabled,
  isPopoverOpen,
}: SessionPanelProps) {
  const outputRef = useRef<HTMLDivElement>(null);
  const workspace = useWorkspace();
  const { dragStyle, onPointerDown } = useFloatingDrag();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("Chat");
  const persistedChatOutput = workspace.workspace.chat_messages.flatMap((message) => [`[${message.role === "user" ? "You" : "Out"}]: ${message.content}`]);
  const displayChatOutput = [...persistedChatOutput, ...sessionOutput].filter((line, index, lines) => lines.indexOf(line) === index);

  useEffect(() => {
    if (isPopoverOpen && activeTab === "Chat" && outputRef.current) {
      requestAnimationFrame(() => {
        if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
      });
    }
  }, [sessionOutput, workspace.workspace.chat_messages, isSessionActive, isPopoverOpen, activeTab]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<string>("workspace_tab", (event) => {
      const allowed = ["Chat", "Today", "Todo", "Freewrite", "Timer", "Memory", "History"];
      if (allowed.includes(event.payload)) setActiveTab(event.payload as WorkspaceTab);
    }).then((dispose) => { unlisten = dispose; });
    return () => unlisten?.();
  }, []);

  return (
    <div className={`popover-panel popover-panel-${characterName}`} style={dragStyle} data-theme={theme}>
      <div className="popover-header" onPointerDown={onPointerDown} onMouseDown={onPointerDown}>
        {/* <div className="popover-header-title" aria-label="Homies">
          <span className="panel-brand-dot" />
          <span>Homies</span>
          <span className={`panel-status ${isSessionActive ? "online" : "idle"}`}>{isSessionActive ? "online" : "idle"}</span>
        </div> */}
        <div className="popover-actions">
          {/* <span className="voice-engine-label" title="Local Whisper/Kokoro temporarily disabled">Browser voice</span> */}
          {/* <button className="icon-btn" onClick={stopSpeaking} title="Stop speaking" aria-label="Stop speaking">■</button> */}
          <button
            className="icon-btn"
            onClick={() => setIsVoiceEnabled(enabled => !enabled)}
            title={isVoiceEnabled ? "Turn spoken replies off" : "Turn spoken replies on"}
            aria-label={isVoiceEnabled ? "Turn spoken replies off" : "Turn spoken replies on"}
          >
            {isVoiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              const p = providers.find((provider) => provider.name === activeProviderName);
              if (p && p.is_installed && p.path) startSession(p.path);
            }}
            title="Restart Session"
          >
            <RefreshCcw size={14} />
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              const lastOut = [...sessionOutput].reverse().find((line) => line.startsWith("[Out]: "));
              if (lastOut) {
                const textToCopy = lastOut.replace("[Out]: ", "").trim();
                navigator.clipboard.writeText(textToCopy);
                setSessionOutput((prev) => [...prev, "[System]: ✓ copied to clipboard"]);
              } else {
                setSessionOutput((prev) => [...prev, "[System]: nothing to copy yet"]);
              }
            }}
            title="Copy Last Response"
          >
            <Copy size={14} />
          </button>
        </div>
      </div>

      <div className="workspace-tabs" role="tablist" aria-label="Workspace">
        {(["Chat", "Today", "Todo", "Freewrite", "Timer", "Memory", "History"] as WorkspaceTab[]).map((tab) => (
          <button key={tab} className={activeTab === tab ? "workspace-tab active" : "workspace-tab"} onClick={() => setActiveTab(tab)} role="tab" aria-selected={activeTab === tab}>{tab}</button>
        ))}
      </div>

      <div ref={outputRef} className={`terminal-output ${activeTab === "Chat" ? "chat-view" : "workspace-content"}`}>
        {activeTab === "Chat" ? (() => {
          const currentP = providers.find((p) => p.name === activeProviderName);
          if (!currentP) return <div>No provider selected.</div>;
          if (!currentP.is_installed) {
            if (currentP.binary === "groq-api") {
              return (
                <div style={{ textAlign: "center", marginTop: "40px" }}>
                  <div style={{ marginBottom: 10, opacity: 0.7 }}>Groq needs an API key.</div>
                  <div className="text-dim">Add <code>GROQ_API_KEY=...</code> to the git-ignored <code>.env</code> file, then restart Homies.</div>
                </div>
              );
            }
            return (
              <div style={{ textAlign: "center", marginTop: "40px" }}>
                <div style={{ marginBottom: 10, opacity: 0.7 }}>{currentP.name} is not installed.</div>
                <button
                  onClick={() => handleInstall(currentP.binary, currentP.name)}
                  style={{
                    padding: "6px 12px",
                    background: "rgba(0,0,0,0.1)",
                    border: "1px solid rgba(0,0,0,0.2)",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  Install {currentP.name}
                </button>
              </div>
            );
          }
          if (!isSessionActive) {
            return (
              <div style={{ textAlign: "center", marginTop: "40px" }}>
                <div className="text-dim">Connecting to {currentP.name}...</div>
              </div>
            );
          }
          return (
            <>
              {displayChatOutput.length === 0 ? (
                <div className="text-dim">Terminal output will appear here...</div>
              ) : (
                displayChatOutput.map((line, i) => {
                  if (line.startsWith("[You]: ")) {
                    return (
                      <div key={i} className="message-user">
                        <span className="message-prefix">{"> "}</span>
                        <span className="message-content">{line.replace("[You]: ", "")}</span>
                      </div>
                    );
                  }
                  if (line.startsWith("[Out]: ")) {
                    const content = line.replace("[Out]: ", "");
                    return (
                      <div key={i} className="message-out">
                        <ReactMarkdown>{content}</ReactMarkdown>
                      </div>
                    );
                  }
                  if (line.startsWith("[Tool]: ")) {
                    const toolContent = line.replace("[Tool]: ", "");
                    return (
                      <div key={i} className="message-tool">
                        <span className="message-prefix">TOOL </span>
                        <span className="message-content">{toolContent}</span>
                      </div>
                    );
                  }
                  if (line.startsWith("[Tool Result]: ")) {
                    const resultContent = line.replace("[Tool Result]: ", "");
                    return (
                      <div key={i} className="message-tool-result">
                        <span className="message-prefix">DONE </span>
                        <span className="message-content">{resultContent}</span>
                      </div>
                    );
                  }
                  if (line.startsWith("[Tool Fail]: ")) {
                    const failContent = line.replace("[Tool Fail]: ", "");
                    return (
                      <div key={i} className="message-tool-fail">
                        <span className="message-prefix">FAIL </span>
                        <span className="message-content">{failContent}</span>
                      </div>
                    );
                  }
                  if (line.startsWith("[System]: ")) {
                    return (
                      <div key={i} className="message-system">
                        <span className="message-prefix">SYSTEM </span>
                        <span className="message-content">{line.replace("[System]: ", "")}</span>
                      </div>
                    );
                  }
                  if (line.startsWith("[Err]: ") || line.startsWith("[Error]: ")) {
                    return (
                      <div key={i} className="message-error">
                        <span className="message-prefix">ERROR </span>
                        <span className="message-content">{line.replace(/^\[Err(?:or)?\]: /, "")}</span>
                      </div>
                    );
                  }
                  return <div key={i} className="message-raw">{line}</div>;
                })
              )}
            </>
          );
        })() : <WorkspaceTabs tab={activeTab} api={workspace} />}
      </div>

      {isSessionActive && (
        <div className="chat-input-container">
          <input
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            placeholder={`Ask ${activeProviderName}...`}
          />
        </div>
      )}
    </div>
  );
}
