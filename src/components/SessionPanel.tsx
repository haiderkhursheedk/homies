import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { RefreshCcw, Copy, Volume2, VolumeX } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { ThemeName } from "../hooks/useAppConfig";
import type { CharacterName, ProviderStatus } from "../types/agent";
import { useWorkspace } from "../hooks/useWorkspace";
import { WorkspaceTabs, type WorkspaceTab } from "./WorkspaceTabs";
import { FounderDashboard, type DashboardTab } from "./FounderDashboard";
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
  workspace: ReturnType<typeof useWorkspace>;
}

type ConversationMessage = { role: "user" | "assistant"; content: string };
type ConversationTurn = { user?: string; assistant?: string };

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
  workspace,
}: SessionPanelProps) {
  const outputRef = useRef<HTMLDivElement>(null);
  const { dragStyle, onPointerDown } = useFloatingDrag();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("Chat");
  const chatMessages: ConversationMessage[] = [];
  const seenMessages = new Set<string>();
  const appendChatMessage = (message: ConversationMessage) => {
    const key = `${message.role}:${message.content}`;
    if (!message.content.trim() || seenMessages.has(key)) return;
    seenMessages.add(key);
    chatMessages.push(message);
  };

  workspace.workspace.chat_messages.forEach((message) => {
    appendChatMessage({
      role: message.role === "user" ? "user" : "assistant",
      content: message.content,
    });
  });
  sessionOutput.forEach((line) => {
    if (line.startsWith("[You]: ")) appendChatMessage({ role: "user", content: line.slice(7) });
    if (line.startsWith("[Out]: ")) appendChatMessage({ role: "assistant", content: line.slice(7) });
  });

  const chatTurns: ConversationTurn[] = [];
  chatMessages.forEach((message) => {
    const lastTurn = chatTurns[chatTurns.length - 1];
    if (message.role === "user") {
      chatTurns.push({ user: message.content });
    } else if (lastTurn && !lastTurn.assistant) {
      lastTurn.assistant = message.content;
    } else {
      chatTurns.push({ assistant: message.content });
    }
  });
  // const chatErrors = sessionOutput
  // .filter((line) => line.startsWith("[Err]: ") || line.startsWith("[Error]: "))
  // .map((line) => line.replace(/^\[Err(?:or)?\]: /, ""));
  const chatDiagnostics = sessionOutput.filter((line) => /^(?:\[Tool\]|\[Tool Result\]|\[Tool Fail\]|\[System\]|\[Err\])/.test(line));
  const dashboardModule: DashboardTab = ({ Cockpit: "home", Projects: "projects", Tasks: "tasks", Memory: "memory", People: "people", Decisions: "decisions", Journal: "journal", Documents: "documents", Meetings: "meetings", Context: "context", Actions: "actions", Plugins: "plugins", Workflows: "workflows" } as Record<string, DashboardTab>)[activeTab] ?? "home";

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
      const allowed = ["Chat", "Timer", "Cockpit", "Projects", "Tasks", "Memory", "People", "Decisions", "Journal", "Documents", "Meetings", "Context", "Actions", "Plugins", "Workflows"];
      if (allowed.includes(event.payload)) setActiveTab(event.payload as WorkspaceTab);
    }).then((dispose) => { unlisten = dispose; }).catch(() => { });
    return () => unlisten?.();
  }, []);

  return (
    <div className={`popover-panel popover-panel-${characterName}`} style={dragStyle} data-theme={theme}>
      <div className="popover-header" onPointerDown={onPointerDown} onMouseDown={onPointerDown}>
        <div className="window-chrome" aria-label="Session window controls">
          <span className="window-control window-control-close" aria-hidden="true" />
          <span className="window-control window-control-minimize" aria-hidden="true" />
          <span className="window-control window-control-maximize" aria-hidden="true" />
        </div>
        <div className="popover-header-title" aria-label="Homies session">
          <span className="panel-brand-dot" />
          <span>Homies</span>
          <span className={`panel-status ${isSessionActive ? "online" : "idle"}`}>{isSessionActive ? "Active" : "Idle"}</span>
        </div>
        <div className="popover-actions">
          {/* <span className="voice-engine-label" title="Local Whisper/Kokoro temporarily disabled">Browser voice</span> */}
          {/* <button className="icon-btn" onClick={stopSpeaking} title="Stop speaking" aria-label="Stop speaking">■</button> */}
          <button
            className="icon-btn"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setIsVoiceEnabled(enabled => !enabled)}
            title={isVoiceEnabled ? "Turn spoken replies off" : "Turn spoken replies on"}
            aria-label={isVoiceEnabled ? "Turn spoken replies off" : "Turn spoken replies on"}
          >
            {isVoiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button
            className="icon-btn"
            onPointerDown={(event) => event.stopPropagation()}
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
            onPointerDown={(event) => event.stopPropagation()}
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

      <div className="session-body">
        <aside className="dashboard-sidebar" aria-label="Founder dashboard modules">
          <div className="dashboard-sidebar-label">FOUNDER OS</div>
          {([["Cockpit", "home"], ["Projects", "projects"], ["Tasks", "tasks"], ["Memory", "memory"], ["People", "people"], ["Decisions", "decisions"], ["Journal", "journal"], ["Documents", "documents"]] as Array<[WorkspaceTab, DashboardTab]>).map(([label]) => (
            <button key={label} className={activeTab === label ? "dashboard-sidebar-item active" : "dashboard-sidebar-item"} onClick={() => setActiveTab(label)}><span className="dashboard-sidebar-icon" />{label}</button>
          ))}
          {/* <div className="dashboard-sidebar-divider" /> */}
          {/* <div className="dashboard-sidebar-label">V2 CONTEXT</div> */}
          {([["Meetings", "meetings"], ["Context", "context"]] as Array<[WorkspaceTab, DashboardTab]>).map(([label]) => <button key={label} className={activeTab === label ? "dashboard-sidebar-item active" : "dashboard-sidebar-item"} onClick={() => setActiveTab(label)}><span className="dashboard-sidebar-icon" />{label}</button>)}
          {/* <div className="dashboard-sidebar-divider" /> */}
          {/* <div className="dashboard-sidebar-label">V3 ACTIONS</div> */}
          <button className={activeTab === "Actions" ? "dashboard-sidebar-item active" : "dashboard-sidebar-item"} onClick={() => setActiveTab("Actions")}><span className="dashboard-sidebar-icon" />Approvals</button>
          {/* <div className="dashboard-sidebar-divider" /> */}
          {/* <div className="dashboard-sidebar-label">V4 SYSTEM</div> */}
          <button className={activeTab === "Plugins" ? "dashboard-sidebar-item active" : "dashboard-sidebar-item"} onClick={() => setActiveTab("Plugins")}><span className="dashboard-sidebar-icon" />Integrations</button>
          <button className={activeTab === "Workflows" ? "dashboard-sidebar-item active" : "dashboard-sidebar-item"} onClick={() => setActiveTab("Workflows")}><span className="dashboard-sidebar-icon" />Workflows</button>
          {/* <div className="dashboard-sidebar-divider" /> */}
          {/* <div className="dashboard-sidebar-label">SECONDARY</div> */}
          {(["Chat", "Timer"] as WorkspaceTab[]).map((tab) => <button key={tab} className={activeTab === tab ? "dashboard-sidebar-item active" : "dashboard-sidebar-item"} onClick={() => setActiveTab(tab)}><span className="dashboard-sidebar-icon" />{tab}</button>)}
        </aside>

        <div ref={outputRef} className={`terminal-output ${activeTab === "Chat" ? "chat-view" : "workspace-content"}`}>
          {activeTab !== "Chat" && activeTab !== "Timer" && activeTab !== "Cockpit" && <button className="module-backbar" onClick={() => setActiveTab("Cockpit")} aria-label="Back to Cockpit">← Back to Cockpit</button>}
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
                {chatTurns.length === 0 ? (
                  <div className="chat-empty-state">
                    <div className="chat-empty-icon">✦</div>
                    <div>Start a conversation with {currentP.name}</div>
                    <small>Your messages and replies will appear here.</small>
                  </div>
                ) : (
                  chatTurns.map((turn, i) => (
                    <div key={`${turn.user ?? "assistant"}-${i}`} className="conversation-turn">
                      {turn.user && (
                        <div className="message-user">
                          <span className="message-prompt">&gt;</span>
                          <div className="message-stack">
                            <span className="message-role">You</span>
                            <span className="message-content">{turn.user}</span>
                          </div>
                          <span className="message-avatar user-avatar">Y</span>
                        </div>
                      )}
                      {turn.assistant && (
                        <div className="message-out">
                          <span className="message-avatar assistant-avatar">F</span>
                          <div className="message-stack">
                            <span className="message-role">Farza</span>
                            <ReactMarkdown>{turn.assistant}</ReactMarkdown>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
                {chatDiagnostics.map((line, i) => {
                  const match = line.match(/^\[([^\]]+)\]:\s?(.*)$/);
                  if (!match) return null;
                  const label = match[1] === "Tool Result" ? "DONE" : match[1] === "Tool Fail" ? "FAIL" : match[1] === "Err" ? "ERROR" : match[1].toUpperCase();
                  return <div key={`diagnostic-${i}`} className="message-diagnostic"><strong>{label}</strong><span>{match[2]}</span></div>;
                })}
              </>
            );
          })() : activeTab === "Timer" ? <WorkspaceTabs tab="Timer" api={workspace} /> : <FounderDashboard key={activeTab} api={workspace} module={dashboardModule} showNav={false} onModuleChange={(module) => setActiveTab(module === "home" ? "Cockpit" : ({ projects: "Projects", tasks: "Tasks", memory: "Memory", people: "People", decisions: "Decisions", journal: "Journal", documents: "Documents", meetings: "Meetings", context: "Context", actions: "Actions", plugins: "Plugins", workflows: "Workflows" } as Record<string, WorkspaceTab>)[module] ?? "Cockpit")} />}
        </div>
      </div>

      {isSessionActive && activeTab === "Chat" && (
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
